DROP POLICY IF EXISTS "Admin upload branding" ON storage.objects;
DROP POLICY IF EXISTS "Admin update branding" ON storage.objects;
DROP POLICY IF EXISTS "Admin delete branding" ON storage.objects;

CREATE POLICY "Ngarko branding sipas bibliotekes"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'tenant-branding'
  AND public.can_access_tenant(auth.uid(), ((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Perditeso branding sipas bibliotekes"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'tenant-branding'
  AND public.can_access_tenant(auth.uid(), ((storage.foldername(name))[1])::uuid)
)
WITH CHECK (
  bucket_id = 'tenant-branding'
  AND public.can_access_tenant(auth.uid(), ((storage.foldername(name))[1])::uuid)
);

CREATE POLICY "Fshi branding sipas bibliotekes"
ON storage.objects
FOR DELETE
TO authenticated
USING (
  bucket_id = 'tenant-branding'
  AND public.can_access_tenant(auth.uid(), ((storage.foldername(name))[1])::uuid)
);