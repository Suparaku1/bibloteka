CREATE OR REPLACE FUNCTION public.can_access_tenant(_uid uuid, _tenant uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT public.is_super_admin(_uid)
    OR EXISTS (
      SELECT 1
      FROM public.user_roles ur
      JOIN public.tenants t ON t.id = ur.tenant_id
      WHERE ur.user_id = _uid
        AND ur.tenant_id = _tenant
        AND ur.role = 'admin'
        AND t.is_blocked = false
    )
$$;

CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT ur.tenant_id
  FROM public.user_roles ur
  JOIN public.tenants t ON t.id = ur.tenant_id
  WHERE ur.user_id = auth.uid()
    AND ur.role = 'admin'
    AND ur.tenant_id IS NOT NULL
    AND t.is_blocked = false
  LIMIT 1
$$;

DROP POLICY IF EXISTS "Perdoruesit shohin rolet e veta" ON public.user_roles;
DROP POLICY IF EXISTS "Admin menaxhon rolet" ON public.user_roles;

CREATE POLICY "Shih rolet sipas aksesit"
ON public.user_roles
FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
  OR public.is_super_admin(auth.uid())
  OR (tenant_id IS NOT NULL AND public.can_access_tenant(auth.uid(), tenant_id))
);

CREATE POLICY "Super-admin menaxhon rolet"
ON public.user_roles
FOR ALL
TO authenticated
USING (public.is_super_admin(auth.uid()))
WITH CHECK (public.is_super_admin(auth.uid()));