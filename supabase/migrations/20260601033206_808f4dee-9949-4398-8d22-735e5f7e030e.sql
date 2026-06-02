
ALTER TABLE public.librat     ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();
ALTER TABLE public.nxenesit   ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();
ALTER TABLE public.huazimet   ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();
ALTER TABLE public.autoret    ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();
ALTER TABLE public.kategorite ALTER COLUMN tenant_id SET DEFAULT public.current_tenant_id();
