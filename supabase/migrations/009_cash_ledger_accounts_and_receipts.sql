-- =================================================================
-- ERP PLANTA INDUSTRIAL INCEGUA S.R.L. - MIGRACIÓN 009
-- Libro de Compra y Venta (/caja): Cuentas, Comprobantes y Categorías
-- =================================================================

-- 1. Columnas de cuenta afectada, comprobante y beneficiario en public.cash_ledger
alter table public.cash_ledger
  add column if not exists account_type text default 'efectivo',
  add column if not exists receipt_number text,
  add column if not exists beneficiary text;

-- 2. Ampliar constraint de category para incluir 'flete'
do $$ begin
  alter table public.cash_ledger drop constraint if exists cash_ledger_category_check;
  alter table public.cash_ledger
    add constraint cash_ledger_category_check
    check (category in ('planilla', 'anticipo', 'compra_insumo', 'venta', 'combustible', 'mantenimiento', 'flete', 'otro'));
exception when others then null;
end $$;

-- 3. Constraint de account_type
do $$ begin
  alter table public.cash_ledger drop constraint if exists cash_ledger_account_type_check;
  alter table public.cash_ledger
    add constraint cash_ledger_account_type_check
    check (account_type in ('efectivo', 'banco'));
exception when others then null;
end $$;

-- 4. Índices de rendimiento
create index if not exists idx_cash_ledger_account_type on public.cash_ledger(account_type);
create index if not exists idx_cash_ledger_category on public.cash_ledger(category);

-- 5. Permisos explícitos (GRANT) para roles de Supabase
grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on table public.cash_ledger to authenticated;
grant all privileges on table public.cash_ledger to service_role;

-- 6. Políticas RLS reforzadas para public.cash_ledger
alter table public.cash_ledger enable row level security;

drop policy if exists "Cash ledger access" on public.cash_ledger;
create policy "Cash ledger access" on public.cash_ledger
  for all
  to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas']));
