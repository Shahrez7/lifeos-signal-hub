
-- Lock down SECURITY DEFINER functions: revoke from public/anon/authenticated
revoke execute on function public.has_role(uuid, public.app_role) from public, anon, authenticated;
revoke execute on function public.is_operator_or_admin(uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user_role() from public, anon, authenticated;

-- Re-grant only to roles that need it (RLS policies and the auth trigger run as postgres/supabase_auth_admin)
-- These are still callable from RLS USING clauses because RLS evaluates as definer of the policy.
-- Pin search_path on remaining function
create or replace function public.touch_updated_at()
returns trigger language plpgsql
security invoker
set search_path = public
as $$
begin new.updated_at = now(); return new; end;
$$;
