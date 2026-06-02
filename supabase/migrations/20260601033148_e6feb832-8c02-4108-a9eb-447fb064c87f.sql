
-- 1. TABELA TENANTS
CREATE TABLE public.tenants (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  school_name TEXT NOT NULL,
  admin_name TEXT,
  logo_url TEXT,
  favicon_url TEXT,
  owner_user_id UUID,
  is_blocked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.tenants TO authenticated;
GRANT ALL ON public.tenants TO service_role;

ALTER TABLE public.tenants ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER update_tenants_updated_at
BEFORE UPDATE ON public.tenants
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2. SHTO tenant_id
ALTER TABLE public.librat      ADD COLUMN tenant_id UUID;
ALTER TABLE public.nxenesit    ADD COLUMN tenant_id UUID;
ALTER TABLE public.huazimet    ADD COLUMN tenant_id UUID;
ALTER TABLE public.autoret     ADD COLUMN tenant_id UUID;
ALTER TABLE public.kategorite  ADD COLUMN tenant_id UUID;
ALTER TABLE public.user_roles  ADD COLUMN tenant_id UUID;

-- 3. BACKFILL — çaktivizo triggers gjatë update-it për të shmangur konfliktet
ALTER TABLE public.librat     DISABLE TRIGGER USER;
ALTER TABLE public.nxenesit   DISABLE TRIGGER USER;
ALTER TABLE public.huazimet   DISABLE TRIGGER USER;
ALTER TABLE public.autoret    DISABLE TRIGGER USER;
ALTER TABLE public.kategorite DISABLE TRIGGER USER;

DO $$
DECLARE
  _default_tenant UUID;
  _super_uid UUID;
BEGIN
  SELECT id INTO _super_uid FROM auth.users
  WHERE lower(email) = lower('enkeledabedhija@gmail.com')
  ORDER BY created_at ASC LIMIT 1;

  INSERT INTO public.tenants (school_name, admin_name, owner_user_id)
  VALUES ('Shkolla Profesionale Elbasan', 'Enkeleda Bedhija', _super_uid)
  RETURNING id INTO _default_tenant;

  UPDATE public.librat      SET tenant_id = _default_tenant;
  UPDATE public.nxenesit    SET tenant_id = _default_tenant;
  UPDATE public.huazimet    SET tenant_id = _default_tenant;
  UPDATE public.autoret     SET tenant_id = _default_tenant;
  UPDATE public.kategorite  SET tenant_id = _default_tenant;

  IF _super_uid IS NOT NULL THEN
    DELETE FROM public.user_roles WHERE user_id = _super_uid;
    INSERT INTO public.user_roles (user_id, role, tenant_id)
    VALUES (_super_uid, 'super_admin', NULL);
  END IF;
END $$;

ALTER TABLE public.librat     ENABLE TRIGGER USER;
ALTER TABLE public.nxenesit   ENABLE TRIGGER USER;
ALTER TABLE public.huazimet   ENABLE TRIGGER USER;
ALTER TABLE public.autoret    ENABLE TRIGGER USER;
ALTER TABLE public.kategorite ENABLE TRIGGER USER;

ALTER TABLE public.librat      ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.nxenesit    ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.huazimet    ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.autoret     ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE public.kategorite  ALTER COLUMN tenant_id SET NOT NULL;

ALTER TABLE public.librat      ADD CONSTRAINT librat_tenant_fk     FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.nxenesit    ADD CONSTRAINT nxenesit_tenant_fk   FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.huazimet    ADD CONSTRAINT huazimet_tenant_fk   FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.autoret     ADD CONSTRAINT autoret_tenant_fk    FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.kategorite  ADD CONSTRAINT kategorite_tenant_fk FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;
ALTER TABLE public.user_roles  ADD CONSTRAINT user_roles_tenant_fk FOREIGN KEY (tenant_id) REFERENCES public.tenants(id) ON DELETE CASCADE;

CREATE INDEX idx_librat_tenant     ON public.librat(tenant_id);
CREATE INDEX idx_nxenesit_tenant   ON public.nxenesit(tenant_id);
CREATE INDEX idx_huazimet_tenant   ON public.huazimet(tenant_id);
CREATE INDEX idx_autoret_tenant    ON public.autoret(tenant_id);
CREATE INDEX idx_kategorite_tenant ON public.kategorite(tenant_id);

-- 4. FUNKSIONE NDIHMËSE
CREATE OR REPLACE FUNCTION public.is_super_admin(_uid UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND role = 'super_admin') $$;

CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS UUID LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT tenant_id FROM public.user_roles
       WHERE user_id = auth.uid() AND role = 'admin' AND tenant_id IS NOT NULL LIMIT 1 $$;

CREATE OR REPLACE FUNCTION public.can_access_tenant(_uid UUID, _tenant UUID)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT public.is_super_admin(_uid)
       OR EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _uid AND tenant_id = _tenant) $$;

-- 5. TRIGGER PËR TENANT_ID AUTOMATIK
CREATE OR REPLACE FUNCTION public.set_tenant_id_default()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.tenant_id IS NULL THEN
    NEW.tenant_id := public.current_tenant_id();
  END IF;
  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'Nuk është caktuar biblioteka për këtë veprim.';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER set_tenant_librat     BEFORE INSERT ON public.librat     FOR EACH ROW EXECUTE FUNCTION public.set_tenant_id_default();
CREATE TRIGGER set_tenant_nxenesit   BEFORE INSERT ON public.nxenesit   FOR EACH ROW EXECUTE FUNCTION public.set_tenant_id_default();
CREATE TRIGGER set_tenant_huazimet   BEFORE INSERT ON public.huazimet   FOR EACH ROW EXECUTE FUNCTION public.set_tenant_id_default();
CREATE TRIGGER set_tenant_autoret    BEFORE INSERT ON public.autoret    FOR EACH ROW EXECUTE FUNCTION public.set_tenant_id_default();
CREATE TRIGGER set_tenant_kategorite BEFORE INSERT ON public.kategorite FOR EACH ROW EXECUTE FUNCTION public.set_tenant_id_default();

-- 6. RLS I RI
DROP POLICY IF EXISTS "Librat jane publike per lexim"     ON public.librat;
DROP POLICY IF EXISTS "Vetem admin shton libra"           ON public.librat;
DROP POLICY IF EXISTS "Vetem admin perditeson libra"      ON public.librat;
DROP POLICY IF EXISTS "Vetem admin fshin libra"           ON public.librat;
DROP POLICY IF EXISTS "Nxenesit jane publike per lexim"   ON public.nxenesit;
DROP POLICY IF EXISTS "Vetem admin shton nxenes"          ON public.nxenesit;
DROP POLICY IF EXISTS "Vetem admin perditeson nxenes"     ON public.nxenesit;
DROP POLICY IF EXISTS "Vetem admin fshin nxenes"          ON public.nxenesit;
DROP POLICY IF EXISTS "Huazimet jane publike per lexim"   ON public.huazimet;
DROP POLICY IF EXISTS "Vetem admin shton huazime"         ON public.huazimet;
DROP POLICY IF EXISTS "Vetem admin perditeson huazime"    ON public.huazimet;
DROP POLICY IF EXISTS "Vetem admin fshin huazime"         ON public.huazimet;
DROP POLICY IF EXISTS "Autoret jane publike per lexim"    ON public.autoret;
DROP POLICY IF EXISTS "Vetem admin shton autore"          ON public.autoret;
DROP POLICY IF EXISTS "Vetem admin perditeson autore"     ON public.autoret;
DROP POLICY IF EXISTS "Vetem admin fshin autore"          ON public.autoret;
DROP POLICY IF EXISTS "Kategorite jane publike per lexim" ON public.kategorite;
DROP POLICY IF EXISTS "Vetem admin shton kategori"        ON public.kategorite;
DROP POLICY IF EXISTS "Vetem admin perditeson kategori"   ON public.kategorite;
DROP POLICY IF EXISTS "Vetem admin fshin kategori"        ON public.kategorite;

REVOKE SELECT ON public.librat, public.nxenesit, public.huazimet, public.autoret, public.kategorite FROM anon;

CREATE POLICY "Tenant access librat"     ON public.librat     FOR ALL TO authenticated USING (public.can_access_tenant(auth.uid(), tenant_id)) WITH CHECK (public.can_access_tenant(auth.uid(), tenant_id));
CREATE POLICY "Tenant access nxenesit"   ON public.nxenesit   FOR ALL TO authenticated USING (public.can_access_tenant(auth.uid(), tenant_id)) WITH CHECK (public.can_access_tenant(auth.uid(), tenant_id));
CREATE POLICY "Tenant access huazimet"   ON public.huazimet   FOR ALL TO authenticated USING (public.can_access_tenant(auth.uid(), tenant_id)) WITH CHECK (public.can_access_tenant(auth.uid(), tenant_id));
CREATE POLICY "Tenant access autoret"    ON public.autoret    FOR ALL TO authenticated USING (public.can_access_tenant(auth.uid(), tenant_id)) WITH CHECK (public.can_access_tenant(auth.uid(), tenant_id));
CREATE POLICY "Tenant access kategorite" ON public.kategorite FOR ALL TO authenticated USING (public.can_access_tenant(auth.uid(), tenant_id)) WITH CHECK (public.can_access_tenant(auth.uid(), tenant_id));

CREATE POLICY "Shih bibliotekat"   ON public.tenants FOR SELECT TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.can_access_tenant(auth.uid(), id));
CREATE POLICY "Krijo biblioteka"   ON public.tenants FOR INSERT TO authenticated
  WITH CHECK (public.is_super_admin(auth.uid()));
CREATE POLICY "Perditeso bibliotekat" ON public.tenants FOR UPDATE TO authenticated
  USING (public.is_super_admin(auth.uid()) OR public.can_access_tenant(auth.uid(), id))
  WITH CHECK (public.is_super_admin(auth.uid()) OR public.can_access_tenant(auth.uid(), id));
CREATE POLICY "Fshi biblioteka"    ON public.tenants FOR DELETE TO authenticated
  USING (public.is_super_admin(auth.uid()));

-- 7. STORAGE BUCKET
INSERT INTO storage.buckets (id, name, public)
VALUES ('tenant-branding', 'tenant-branding', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Branding publik lexim"
  ON storage.objects FOR SELECT TO public
  USING (bucket_id = 'tenant-branding');
CREATE POLICY "Admin upload branding"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'tenant-branding');
CREATE POLICY "Admin update branding"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'tenant-branding');
CREATE POLICY "Admin delete branding"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'tenant-branding');
