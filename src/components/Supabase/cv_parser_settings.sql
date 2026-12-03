-- Corrections an administrator writes for the CV import AI.
-- Run this once in the Supabase SQL Editor.
-- Anyone can read the notes so the next PDF or Word import follows them.
-- Only an administrator can change them.

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND is_admin = TRUE
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.is_admin_user() TO authenticated;

CREATE TABLE IF NOT EXISTS public.cv_parser_settings (
  id text PRIMARY KEY,
  corrections text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

INSERT INTO public.cv_parser_settings (id, corrections)
VALUES ('default', '')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.cv_parser_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read CV parser corrections" ON public.cv_parser_settings;
CREATE POLICY "Anyone can read CV parser corrections"
  ON public.cv_parser_settings
  FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "Admins can insert CV parser corrections" ON public.cv_parser_settings;
CREATE POLICY "Admins can insert CV parser corrections"
  ON public.cv_parser_settings
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS "Admins can update CV parser corrections" ON public.cv_parser_settings;
CREATE POLICY "Admins can update CV parser corrections"
  ON public.cv_parser_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

GRANT SELECT ON public.cv_parser_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.cv_parser_settings TO authenticated;
