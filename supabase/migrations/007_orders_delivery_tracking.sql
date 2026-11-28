-- =================================================================
-- ERP PLANTA INDUSTRIAL INCEGUA S.R.L. - MIGRACIÓN 007
-- Control de Permanencia en Patio, Avisos al Cliente y Tracking de Retiro
-- =================================================================

-- 1. Columnas de estado operativo, financiero y tracking de patio en public.orders
alter table public.orders
  add column if not exists order_type text default 'stock',
  add column if not exists operational_status text default 'listo_en_bodega',
  add column if not exists payment_status text default 'por_cobrar',
  add column if not exists amount_paid numeric(12,2) default 0.00,
  add column if not exists ready_at timestamptz,
  add column if not exists notified_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists pickup_person text,
  add column if not exists vehicle_plate text;

-- 2. Backfill seguro para pedidos existentes listos en bodega/patio sin ready_at
update public.orders
set ready_at = coalesce(ready_at, created_at, now())
where ready_at is null
  and (
    operational_status = 'listo_en_bodega'
    or (operational_status is null and coalesce(order_type, 'stock') = 'stock')
  );

-- Backfill de delivered_at para pedidos ya entregados sin fecha de entrega registrada
update public.orders
set delivered_at = coalesce(delivered_at, created_at, now())
where delivered_at is null
  and (status = 'vendido' or delivery_status = 'entregado' or operational_status = 'entregado');

-- 3. Índices para consultas rápidas de patio y entregas comprometidas
create index if not exists idx_orders_operational_status on public.orders(operational_status);
create index if not exists idx_orders_ready_at on public.orders(ready_at);
create index if not exists idx_orders_delivery_status on public.orders(delivery_status);

-- 4. Permisos explícitos (GRANT) para roles de Supabase
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.orders to authenticated;
grant select, insert, update, delete on table public.order_items to authenticated;
grant all privileges on table public.orders to service_role;
grant all privileges on table public.order_items to service_role;

-- 5. Políticas RLS reforzadas para Pedidos y Entregas
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Orders access" on public.orders;
create policy "Orders access" on public.orders
  for all
  to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));

drop policy if exists "Order items access" on public.order_items;
create policy "Order items access" on public.order_items
  for all
  to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));
