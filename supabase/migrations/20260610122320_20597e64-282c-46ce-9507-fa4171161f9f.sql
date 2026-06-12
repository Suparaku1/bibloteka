-- Shto rolin student dhe enum-in e llojit të librit
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'student';

DO $$ BEGIN
  CREATE TYPE public.lloji_libri AS ENUM ('fizik', 'dixhital');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.statusi_kerkeses AS ENUM ('ne_pritje', 'aprovuar', 'refuzuar', 'marre', 'kthyer', 'demtuar');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;