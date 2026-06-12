-- Politikat e bucket-it 'digital-books' (privat)
CREATE POLICY "Admin upload digital-books"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'digital-books'
  AND (public.is_super_admin(auth.uid()) OR public.has_role(auth.uid(),'admin'))
);

CREATE POLICY "Admin update digital-books"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'digital-books' AND (public.is_super_admin(auth.uid()) OR public.has_role(auth.uid(),'admin')))
WITH CHECK (bucket_id = 'digital-books' AND (public.is_super_admin(auth.uid()) OR public.has_role(auth.uid(),'admin')));

CREATE POLICY "Admin delete digital-books"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'digital-books' AND (public.is_super_admin(auth.uid()) OR public.has_role(auth.uid(),'admin')));

CREATE POLICY "Admin read digital-books"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'digital-books' AND (public.is_super_admin(auth.uid()) OR public.has_role(auth.uid(),'admin')));