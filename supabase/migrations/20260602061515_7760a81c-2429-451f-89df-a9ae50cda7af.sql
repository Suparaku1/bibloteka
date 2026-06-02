CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT COALESCE(
    (
      SELECT ur.tenant_id
      FROM public.user_roles ur
      JOIN public.tenants t ON t.id = ur.tenant_id
      WHERE ur.user_id = auth.uid()
        AND ur.role = 'admin'
        AND ur.tenant_id IS NOT NULL
        AND t.is_blocked = false
      LIMIT 1
    ),
    (
      SELECT t.id
      FROM public.tenants t
      WHERE t.owner_user_id = auth.uid()
      ORDER BY t.created_at ASC
      LIMIT 1
    )
  )
$$;