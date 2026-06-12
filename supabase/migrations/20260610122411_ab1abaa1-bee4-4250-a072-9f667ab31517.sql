-- 1) Kolona të reja te librat
ALTER TABLE public.librat
  ADD COLUMN IF NOT EXISTS lloji public.lloji_libri NOT NULL DEFAULT 'fizik',
  ADD COLUMN IF NOT EXISTS pdf_path TEXT;

-- 2) Lidhja e nxenesit me llogarinë auth
ALTER TABLE public.nxenesit
  ADD COLUMN IF NOT EXISTS user_id UUID;
CREATE INDEX IF NOT EXISTS idx_nxenesit_user ON public.nxenesit(user_id);

-- 3) Përditëso current_tenant_id që të mbulojë edhe student-ët
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT ur.tenant_id FROM public.user_roles ur
      JOIN public.tenants t ON t.id = ur.tenant_id
      WHERE ur.user_id = auth.uid()
        AND ur.role IN ('admin','student')
        AND ur.tenant_id IS NOT NULL
        AND t.is_blocked = false
      LIMIT 1),
    (SELECT t.id FROM public.tenants t
      WHERE t.owner_user_id = auth.uid()
      ORDER BY t.created_at ASC LIMIT 1)
  )
$$;

-- 4) Helper: roli aktual
CREATE OR REPLACE FUNCTION public.is_student(_uid UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role = 'student') $$;

CREATE OR REPLACE FUNCTION public.student_tenant_id(_uid UUID)
RETURNS UUID LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT tenant_id FROM public.user_roles WHERE user_id = _uid AND role = 'student' LIMIT 1 $$;

-- 5) Tabela e kërkesave
CREATE TABLE IF NOT EXISTS public.huazim_kerkesat (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  liber_id UUID NOT NULL REFERENCES public.librat(id) ON DELETE CASCADE,
  student_user_id UUID NOT NULL,
  nxenes_id UUID REFERENCES public.nxenesit(id) ON DELETE SET NULL,
  data_kerkese_marrjes DATE NOT NULL,
  data_kerkese_kthimit DATE NOT NULL,
  statusi public.statusi_kerkeses NOT NULL DEFAULT 'ne_pritje',
  koment_admin TEXT,
  koment_demtimi TEXT,
  cmim_demtimi NUMERIC(10,2),
  huazim_id UUID REFERENCES public.huazimet(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.huazim_kerkesat TO authenticated;
GRANT ALL ON public.huazim_kerkesat TO service_role;
ALTER TABLE public.huazim_kerkesat ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_kerkesat_tenant ON public.huazim_kerkesat(tenant_id);
CREATE INDEX IF NOT EXISTS idx_kerkesat_student ON public.huazim_kerkesat(student_user_id);
CREATE INDEX IF NOT EXISTS idx_kerkesat_liber ON public.huazim_kerkesat(liber_id);

CREATE TRIGGER set_kerkesat_tenant
BEFORE INSERT ON public.huazim_kerkesat
FOR EACH ROW EXECUTE FUNCTION public.set_tenant_id_default();

CREATE TRIGGER update_kerkesat_updated_at
BEFORE UPDATE ON public.huazim_kerkesat
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 6) RLS për huazim_kerkesat
CREATE POLICY "Studenti sheh kerkesat e veta"
  ON public.huazim_kerkesat FOR SELECT TO authenticated
  USING (student_user_id = auth.uid() OR public.can_access_tenant(auth.uid(), tenant_id));

CREATE POLICY "Studenti krijon kerkesat e veta"
  ON public.huazim_kerkesat FOR INSERT TO authenticated
  WITH CHECK (student_user_id = auth.uid() AND public.is_student(auth.uid()) AND tenant_id = public.student_tenant_id(auth.uid()));

CREATE POLICY "Admin modifikon kerkesat e tenant-it"
  ON public.huazim_kerkesat FOR UPDATE TO authenticated
  USING (public.can_access_tenant(auth.uid(), tenant_id))
  WITH CHECK (public.can_access_tenant(auth.uid(), tenant_id));

CREATE POLICY "Admin fshin kerkesat e tenant-it"
  ON public.huazim_kerkesat FOR DELETE TO authenticated
  USING (public.can_access_tenant(auth.uid(), tenant_id));

-- 7) Lexim publik i emrave të shkollave (për faqen e regjistrimit)
GRANT SELECT ON public.tenants TO anon;
CREATE POLICY "Publiku sheh shkollat aktive"
  ON public.tenants FOR SELECT TO anon
  USING (is_blocked = false);

-- 8) Studenti i ri mund të krijoje vetveten te nxenesit me tenant-in që zgjedh
DROP POLICY IF EXISTS "Studenti krijon profilin e vet" ON public.nxenesit;
CREATE POLICY "Studenti krijon profilin e vet"
  ON public.nxenesit FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_student(auth.uid()) AND tenant_id = public.student_tenant_id(auth.uid()));

-- 9) Studenti lexon librat e shkollës së vet (ekzistuesja can_access_tenant nuk e mbulonte; e zgjerojmë)
CREATE OR REPLACE FUNCTION public.can_access_tenant(_uid UUID, _tenant UUID)
RETURNS BOOLEAN LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.is_super_admin(_uid)
    OR EXISTS (
      SELECT 1 FROM public.user_roles ur
      JOIN public.tenants t ON t.id = ur.tenant_id
      WHERE ur.user_id = _uid
        AND ur.tenant_id = _tenant
        AND ur.role IN ('admin','student')
        AND t.is_blocked = false
    )
$$;