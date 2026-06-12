
CREATE OR REPLACE FUNCTION public.expire_digital_kerkesat()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.huazim_kerkesat k
  SET statusi = 'kthyer'
  FROM public.librat l
  WHERE k.liber_id = l.id
    AND l.lloji = 'dixhital'
    AND k.statusi IN ('aprovuar','marre')
    AND k.data_kerkese_kthimit < CURRENT_DATE;
$$;

GRANT EXECUTE ON FUNCTION public.expire_digital_kerkesat() TO authenticated;
