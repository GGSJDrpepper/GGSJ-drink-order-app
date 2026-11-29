begin;

do $$
begin
  if not exists (
    select 1 from private.drink_staff_users s
    join auth.users u on u.id = s.user_id
    where u.email = 'drink-staff@example.com' and u.email_confirmed_at is not null
  ) then
    raise exception 'Confirmed staff login is required before cutover';
  end if;
  if exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and (
        (tablename = 'drink_orders' and policyname not in (
          'drink_orders_select', 'drink_orders_update', 'drink_orders_insert', 'drink_orders_customer_insert'
        )) or
        (tablename = 'drink_app_settings' and policyname not in (
          'drink_app_settings_select', 'drink_app_settings_insert',
          'drink_app_settings_update', 'drink_app_settings_staff_select'
        ))
      )
  ) then
    raise exception 'Unexpected existing policy. Review before cutover';
  end if;
end;
$$;

revoke all on public.drink_orders from public, anon, authenticated;
grant insert on public.drink_orders to anon, authenticated;
grant select, update on public.drink_orders to authenticated;
revoke all on public.drink_app_settings from public, anon, authenticated;
grant select (id, menu) on public.drink_app_settings to anon;
grant select, insert, update on public.drink_app_settings to authenticated;

alter table public.drink_orders enable row level security;
alter table public.drink_app_settings enable row level security;

drop policy if exists drink_orders_select on public.drink_orders;
drop policy if exists drink_orders_insert on public.drink_orders;
drop policy if exists drink_orders_update on public.drink_orders;
create policy drink_orders_select on public.drink_orders for select to authenticated
  using ((select public.is_drink_staff()));
create policy drink_orders_update on public.drink_orders for update to authenticated
  using ((select public.is_drink_staff())) with check ((select public.is_drink_staff()));
create policy drink_orders_insert on public.drink_orders for insert to authenticated
  with check ((select public.is_drink_staff()));
drop policy if exists drink_orders_customer_insert on public.drink_orders;
create policy drink_orders_customer_insert on public.drink_orders for insert to anon
  with check (
    source = 'table' and status = 'ordered' and payment_status = 'uncollected'
    and quantity = 1 and made_at is null and served_at is null and paid_at is null
    and target in ('ring', 'tournament', 'bar')
    and (target = 'bar' or table_no ~ '^[A-H]$' or (target = 'tournament' and table_no in ('', 'bar')))
    and length(drink_name) between 1 and 200
    and length(coalesce(notes, '')) <= 1000
  );

drop policy if exists drink_app_settings_select on public.drink_app_settings;
drop policy if exists drink_app_settings_insert on public.drink_app_settings;
drop policy if exists drink_app_settings_update on public.drink_app_settings;
create policy drink_app_settings_select on public.drink_app_settings for select to anon
  using (id = 'main');
drop policy if exists drink_app_settings_staff_select on public.drink_app_settings;
create policy drink_app_settings_staff_select on public.drink_app_settings for select to authenticated
  using ((select public.is_drink_staff()));
create policy drink_app_settings_insert on public.drink_app_settings for insert to authenticated
  with check ((select public.is_drink_staff()));
create policy drink_app_settings_update on public.drink_app_settings for update to authenticated
  using ((select public.is_drink_staff())) with check ((select public.is_drink_staff()));

create or replace function public.ring_notice_list_public()
returns table (id uuid, created_at timestamptz, acknowledged_at timestamptz, table_no text)
language sql security definer set search_path = ''
as $$
  select n.id, n.created_at, n.acknowledged_at, n.table_no
  from public.ring_application_notifications n
  where public.is_drink_staff() and n.created_at >= now() - interval '7 days'
    and n.resolved_at is null
    and (n.acknowledged_at is null or n.acknowledged_at >= now() - interval '1 hour')
  order by n.created_at desc
  limit 200;
$$;
create or replace function public.ring_notice_ack_public(p_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare changed integer;
begin
  if not public.is_drink_staff() then
    raise exception 'staff access required' using errcode = '42501';
  end if;
  update public.ring_application_notifications
  set acknowledged_at = now()
  where id = p_id and acknowledged_at is null and resolved_at is null
    and created_at >= now() - interval '7 days';
  get diagnostics changed = row_count;
  return changed = 1;
end;
$$;
revoke all on function public.ring_notice_list_public() from public, anon, authenticated;
revoke all on function public.ring_notice_ack_public(uuid) from public, anon, authenticated;
grant execute on function public.ring_notice_list_public() to authenticated;
grant execute on function public.ring_notice_ack_public(uuid) to authenticated;


do $$
begin
  if not has_table_privilege('anon', 'public.drink_orders', 'INSERT')
    or has_any_column_privilege('anon', 'public.drink_orders', 'SELECT')
    or has_any_column_privilege('anon', 'public.drink_orders', 'UPDATE')
    or not has_column_privilege('anon', 'public.drink_app_settings', 'menu', 'SELECT')
    or has_any_column_privilege('anon', 'public.drink_app_settings', 'UPDATE')
    or has_function_privilege('anon', 'public.ring_notice_list_public()', 'EXECUTE')
    or has_function_privilege('anon', 'public.ring_notice_ack_public(uuid)', 'EXECUTE')
  then
    raise exception 'Public permission verification failed';
  end if;
  if not has_table_privilege('authenticated', 'public.drink_orders', 'SELECT')
    or not has_table_privilege('authenticated', 'public.drink_orders', 'UPDATE')
    or not has_function_privilege('authenticated', 'public.ring_notice_list_public()', 'EXECUTE')
  then
    raise exception 'Staff permission verification failed';
  end if;
end;
$$;

commit;
select 1 as staff_access_cutover_ready;
