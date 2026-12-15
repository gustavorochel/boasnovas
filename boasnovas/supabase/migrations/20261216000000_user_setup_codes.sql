alter table public.profiles
  add column email text,
  add column must_change_password boolean not null default false;

update public.profiles as profiles
set email = auth_users.email
from auth.users as auth_users
where profiles.id = auth_users.id
  and profiles.email is distinct from auth_users.email;

create unique index profiles_email_lower_unique
  on public.profiles (lower(email))
  where email is not null;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do update
    set email = excluded.email;

  return new;
end;
$$;

create table public.user_setup_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.user_setup_codes enable row level security;
revoke all on public.user_setup_codes from anon, authenticated;
grant all on public.user_setup_codes to service_role;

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
  returning setup_codes.user_id into matched_user_id;

  return matched_user_id;
end;
$$;

revoke all on function public.consume_user_setup_code(text, text)
  from public, anon, authenticated;
grant execute on function public.consume_user_setup_code(text, text)
  to service_role;
