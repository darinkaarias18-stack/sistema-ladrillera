-- =================================================================
-- ERP PLANTA INDUSTRIAL INCEGUA S.R.L. - MIGRACIÓN 008
-- Modalidades Dinámicas de Entrega (Fábrica, Obra, Exportación)
-- =================================================================

-- 1. Columnas adicionales para transporte externo y documentación de exportación
alter table public.orders
  add column if not exists driver_name text,
  add column if not exists vehicle_plate text,
  add column if not exists export_doc_number text,
  add column if not exists delivery_status text default 'programado';

-- 2. Índice por modalidad de entrega para filtros rápidos en /entregas
create index if not exists idx_orders_delivery_type on public.orders(delivery_type);

-- 3. Permisos explícitos (GRANT) para roles de Supabase
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.orders to authenticated;
grant select, insert, update, delete on table public.order_items to authenticated;
grant all privileges on table public.orders to service_role;
grant all privileges on table public.order_items to service_role;

-- 4. Políticas RLS para Pedidos y Entregas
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
