-- Permit public mobile orders for the dedicated office URL only.
-- Existing A-H table policies and staff read/update policies remain unchanged.
create policy drink_orders_office_insert
  on public.drink_orders
  for insert
  to anon
  with check (
    source = 'table'
    and status = 'ordered'
    and payment_status = 'uncollected'
    and quantity = 1
    and made_at is null
    and served_at is null
    and paid_at is null
    and table_no = '事務所'
    and (
      (target = 'ring' and coalesce(seat_no, '') = '')
      or (target = 'tournament' and seat_no = '__cast__')
    )
    and length(drink_name) between 1 and 200
    and length(coalesce(notes, '')) <= 1000
  );
