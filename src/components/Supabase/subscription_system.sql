-- Monthly subscription for CV download, ID card printing, and document scanning.
-- New users get a 7-day trial from public.users.created_at. No credit columns are used.
-- Run this in the Supabase SQL Editor.

ALTER TABLE public.users
ADD COLUMN IF NOT EXISTS subscription_ends_at timestamptz;

CREATE OR REPLACE FUNCTION public.block_subscription_self_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_is_admin boolean;
BEGIN
  IF NEW.subscription_ends_at IS NOT DISTINCT FROM OLD.subscription_ends_at THEN
    RETURN NEW;
  END IF;

  -- SQL editor and service-role updates have no end-user JWT.
  IF auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(is_admin, false) INTO caller_is_admin
  FROM public.users
  WHERE id = auth.uid();

  IF COALESCE(caller_is_admin, false) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Only an administrator can change a subscription';
END;
$$;

DROP TRIGGER IF EXISTS protect_subscription_ends_at ON public.users;
CREATE TRIGGER protect_subscription_ends_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.block_subscription_self_update();

CREATE OR REPLACE FUNCTION public.activate_monthly_subscription(target_user_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_is_admin boolean;
  new_end timestamptz;
BEGIN
  SELECT COALESCE(is_admin, false) INTO caller_is_admin
  FROM public.users
  WHERE id = auth.uid();

  IF NOT COALESCE(caller_is_admin, false) THEN
    RAISE EXCEPTION 'Only an administrator can activate a subscription';
  END IF;

  UPDATE public.users
  SET subscription_ends_at = GREATEST(COALESCE(subscription_ends_at, now()), now()) + interval '30 days',
      updated_at = now()
  WHERE id = target_user_id
  RETURNING subscription_ends_at INTO new_end;

  IF new_end IS NULL THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  RETURN new_end;
END;
$$;

GRANT EXECUTE ON FUNCTION public.activate_monthly_subscription(uuid) TO authenticated;
