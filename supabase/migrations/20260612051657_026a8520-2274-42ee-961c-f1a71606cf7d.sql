
-- Extensions for cron + http
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- New status: kërkesë për zgjatje afati
ALTER TYPE public.statusi_kerkeses ADD VALUE IF NOT EXISTS 'kerkohet_zgjatje';

-- Kolona për datën e re të kërkuar të kthimit (kur kërkohet zgjatje)
ALTER TABLE public.huazim_kerkesat
  ADD COLUMN IF NOT EXISTS data_zgjatje_kerkuar date;

-- ===================================================================
-- TABELA: notifications
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  kerkesa_id uuid REFERENCES public.huazim_kerkesat(id) ON DELETE CASCADE,
  lloji text NOT NULL,
  titulli text NOT NULL,
  mesazhi text NOT NULL,
  url text,
  e_lexuar boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Përdoruesi sheh njoftimet e veta"
  ON public.notifications FOR SELECT TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Përdoruesi përditëson njoftimet e veta"
  ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, e_lexuar, created_at DESC);

-- ===================================================================
-- TABELA: access_log (përpjekjet për të hapur librin dixhital)
-- ===================================================================
CREATE TABLE IF NOT EXISTS public.digital_access_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid REFERENCES public.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  user_email text,
  kerkesa_id uuid REFERENCES public.huazim_kerkesat(id) ON DELETE SET NULL,
  liber_titulli text,
  rezultati text NOT NULL,
  arsyeja text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.digital_access_log TO authenticated;
GRANT ALL ON public.digital_access_log TO service_role;

ALTER TABLE public.digital_access_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin sheh logun e tenant-it"
  ON public.digital_access_log FOR SELECT TO authenticated
  USING (tenant_id IS NOT NULL AND public.can_access_tenant(auth.uid(), tenant_id) AND NOT public.is_student(auth.uid()));

CREATE INDEX IF NOT EXISTS idx_access_log_tenant ON public.digital_access_log(tenant_id, created_at DESC);

-- ===================================================================
-- FUNKSIONI: skadimi automatik + njoftime
-- ===================================================================
CREATE OR REPLACE FUNCTION public.expire_digital_kerkesat()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT k.id, k.tenant_id, k.student_user_id, l.titulli
    FROM public.huazim_kerkesat k
    JOIN public.librat l ON l.id = k.liber_id
    WHERE l.lloji = 'dixhital'
      AND k.statusi IN ('aprovuar','marre')
      AND k.data_kerkese_kthimit < CURRENT_DATE
  LOOP
    UPDATE public.huazim_kerkesat SET statusi = 'kthyer' WHERE id = r.id;

    -- Njoftim për nxënësin
    INSERT INTO public.notifications (tenant_id, user_id, kerkesa_id, lloji, titulli, mesazhi, url)
    VALUES (r.tenant_id, r.student_user_id, r.id, 'skadim_dixhital',
            'Afati i librit dixhital përfundoi',
            'Afati i huazimit për "' || r.titulli || '" ka skaduar. Mund të kërkoni zgjatje afati nga "Kërkesat e Mia".',
            '/kerkesat-e-mia');

    -- Njoftim për admin(at) e tenant-it
    INSERT INTO public.notifications (tenant_id, user_id, kerkesa_id, lloji, titulli, mesazhi, url)
    SELECT r.tenant_id, ur.user_id, r.id, 'skadim_dixhital',
           'Huazim dixhital përfundoi automatikisht',
           'Libri "' || r.titulli || '" u shënua automatikisht si i kthyer.',
           '/kerkesat'
    FROM public.user_roles ur
    WHERE ur.tenant_id = r.tenant_id AND ur.role = 'admin';
  END LOOP;
END;
$$;

GRANT EXECUTE ON FUNCTION public.expire_digital_kerkesat() TO authenticated;
