alter table public.profiles
  add column is_active boolean not null default true;

create or replace function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and is_active
  );
$$;

revoke all on function public.is_active_user() from public;
grant execute on function public.is_active_user() to authenticated;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and is_active
  );
$$;

create or replace function public.consume_user_setup_code(
  input_email text,
  input_code_hash text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  matched_user_id uuid;
begin
  delete from public.user_setup_codes as setup_codes
  where setup_codes.email = lower(input_email)
    and setup_codes.code_hash = input_code_hash
    and setup_codes.expires_at > now()
    and exists (
      select 1
      from public.profiles
      where profiles.id = setup_codes.user_id
        and profiles.is_active
    )
  returning setup_codes.user_id into matched_user_id;

  return matched_user_id;
end;
$$;

revoke all on function public.consume_user_setup_code(text, text)
  from public, anon, authenticated;
grant execute on function public.consume_user_setup_code(text, text)
  to service_role;
