begin;

create schema if not exists private;
create table if not exists private.drink_staff_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table private.drink_staff_users enable row level security;
revoke all on private.drink_staff_users from public, anon, authenticated;

do $$
declare staff_id uuid;
begin
  select id into strict staff_id
  from auth.users
  where email = 'drink-staff@example.com' and email_confirmed_at is not null;
  insert into private.drink_staff_users (user_id) values (staff_id) on conflict do nothing;
end;
$$;

create or replace function public.is_drink_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.drink_staff_users where user_id = auth.uid()
  );
$$;
revoke all on function public.is_drink_staff() from public, anon, authenticated;
grant execute on function public.is_drink_staff() to authenticated;

commit;
