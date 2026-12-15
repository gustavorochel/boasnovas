-- Execute este script pelo SQL Editor do Supabase depois da migration de profiles.
-- Substitua o valor entre aspas pelo e-mail da conta que deve ser administradora.
do $$
declare
  target_user_id uuid;
begin
  select id
  into target_user_id
  from auth.users
  where lower(email) = lower('SUBSTITUA_PELO_EMAIL_ADMIN');

  if target_user_id is null then
    raise exception 'Não foi encontrada uma conta Auth com esse e-mail.';
  end if;

  update public.profiles
  set role = 'admin'
  where id = target_user_id;

  if not found then
    raise exception 'O perfil da conta não foi encontrado. Aplique primeiro a migration de profiles.';
  end if;
end;
$$;
