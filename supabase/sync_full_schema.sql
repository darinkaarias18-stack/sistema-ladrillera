-- ============================================================================
-- ERP PLANTA INDUSTRIAL INCEGUA S.R.L.
-- SCRIPT ÚNICO IDEMPOTENTE DE SINCRONIZACIÓN TOTAL (ESQUEMA + CRUD + RLS + CACHÉ)
-- Listo para ejecutar en el SQL Editor de Supabase
-- ============================================================================

-- ========== 1. EXTENSIONES Y TIPOS ENUM ==========
create extension if not exists pgcrypto;

do $$ begin
  create type public.user_role as enum (
    'superadmin', 'admin', 'cajero', 'entrega_recepcion', 'ing_produccion', 'produccion', 'ventas'
  );
exception
  when duplicate_object then null;
end $$;

alter type public.user_role add value if not exists 'superadmin';
alter type public.user_role add value if not exists 'admin';
alter type public.user_role add value if not exists 'cajero';
alter type public.user_role add value if not exists 'entrega_recepcion';
alter type public.user_role add value if not exists 'ing_produccion';
alter type public.user_role add value if not exists 'produccion';
alter type public.user_role add value if not exists 'ventas';

do $$ begin
  create type public.pay_frequency as enum ('semanal', 'quincenal', 'mensual');
exception
  when duplicate_object then null;
end $$;

-- ========== 2. TABLAS BASE Y COLUMNAS COMPLETAS (SIN SCHEMA DRIFT) ==========

-- 2.1 PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role public.user_role not null default 'ventas',
  email text,
  position text,
  whatsapp text,
  allowed_modules jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles
  add column if not exists full_name text not null default '',
  add column if not exists role public.user_role not null default 'ventas',
  add column if not exists email text,
  add column if not exists position text,
  add column if not exists whatsapp text,
  add column if not exists allowed_modules jsonb not null default '[]'::jsonb,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.2 EMPLOYEES
create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  document_id text unique not null,
  position text not null default 'Operario',
  hire_date date not null default current_date,
  contract_type text not null default 'fijo',
  pay_frequency public.pay_frequency not null default 'mensual',
  base_salary numeric(10,2) not null default 0.00,
  rate_per_thousand numeric(10,2) not null default 0.00,
  antiquity_bonus_pct numeric(5,2) not null default 0.00,
  frontier_bonus numeric(10,2) not null default 0.00,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.employees
  add column if not exists full_name text not null default '',
  add column if not exists document_id text,
  add column if not exists position text not null default 'Operario',
  add column if not exists hire_date date not null default current_date,
  add column if not exists contract_type text not null default 'fijo',
  add column if not exists pay_frequency public.pay_frequency not null default 'mensual',
  add column if not exists base_salary numeric(10,2) not null default 0.00,
  add column if not exists rate_per_thousand numeric(10,2) not null default 0.00,
  add column if not exists antiquity_bonus_pct numeric(5,2) not null default 0.00,
  add column if not exists frontier_bonus numeric(10,2) not null default 0.00,
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.employees drop constraint if exists employees_contract_type_check;
  alter table public.employees
    add constraint employees_contract_type_check
    check (contract_type in ('fijo', 'destajo', 'temporal'));
exception when others then null;
end $$;

-- 2.3 BRICK_TYPES
create table if not exists public.brick_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  dimensions text,
  weight_kg numeric(5,2) default 0.00,
  sale_price numeric(10,2) not null default 0.00,
  estimated_cost numeric(10,2) default 0.00,
  active boolean not null default true,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.brick_types
  add column if not exists name text not null default '',
  add column if not exists dimensions text,
  add column if not exists weight_kg numeric(5,2) default 0.00,
  add column if not exists sale_price numeric(10,2) not null default 0.00,
  add column if not exists estimated_cost numeric(10,2) default 0.00,
  add column if not exists active boolean not null default true,
  add column if not exists image_url text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.4 PRODUCTION_BATCHES
create table if not exists public.production_batches (
  id uuid primary key default gen_random_uuid(),
  production_date date not null default current_date,
  brick_type_id uuid not null references public.brick_types(id) on delete restrict,
  operator_id uuid not null references public.employees(id) on delete restrict,
  shift text not null default 'mañana',
  quantity_produced integer not null default 0 check (quantity_produced >= 0),
  status text not null default 'verde',
  folio_number text,
  horno text,
  hora_vaciado text,
  sector_asignado text,
  supervisor_id uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (production_date, brick_type_id, operator_id, shift)
);

alter table public.production_batches
  add column if not exists production_date date not null default current_date,
  add column if not exists brick_type_id uuid references public.brick_types(id) on delete restrict,
  add column if not exists operator_id uuid references public.employees(id) on delete restrict,
  add column if not exists shift text not null default 'mañana',
  add column if not exists quantity_produced integer not null default 0,
  add column if not exists status text not null default 'verde',
  add column if not exists folio_number text,
  add column if not exists horno text,
  add column if not exists hora_vaciado text,
  add column if not exists sector_asignado text,
  add column if not exists supervisor_id uuid references public.profiles(id) on delete set null,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.production_batches drop constraint if exists production_batches_shift_check;
  alter table public.production_batches
    add constraint production_batches_shift_check
    check (shift in ('mañana', 'tarde', 'extra'));
exception when others then null;
end $$;

do $$ begin
  alter table public.production_batches drop constraint if exists production_batches_status_check;
  alter table public.production_batches
    add constraint production_batches_status_check
    check (status in ('verde', 'secando', 'horno', 'terminado', 'descartado', 'en_proceso'));
exception when others then null;
end $$;

-- 2.5 PRODUCTION_BATCH_EMPLOYEES
create table if not exists public.production_batch_employees (
  batch_id uuid not null references public.production_batches(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  primary key (batch_id, employee_id)
);

-- 2.6 INVENTORY_STOCK
create table if not exists public.inventory_stock (
  id uuid primary key default gen_random_uuid(),
  brick_type_id uuid not null references public.brick_types(id) on delete cascade,
  location text not null check (location in ('patio_secado', 'horno', 'bodega_terminado')),
  quantity integer not null default 0 check (quantity >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brick_type_id, location)
);

alter table public.inventory_stock
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.7 INVENTORY_MOVEMENTS
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  brick_type_id uuid not null references public.brick_types(id) on delete restrict,
  movement_type text not null check (movement_type in ('entrada', 'salida', 'traslado', 'ajuste')),
  quantity integer not null,
  from_location text check (from_location is null or from_location in ('patio_secado', 'horno', 'bodega_terminado')),
  to_location text check (to_location is null or to_location in ('patio_secado', 'horno', 'bodega_terminado')),
  reference_id uuid,
  reference_type text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.inventory_movements
  add column if not exists reference_id uuid,
  add column if not exists reference_type text,
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now();

-- 2.8 CUSTOMERS
create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  address text,
  city text,
  department text,
  tax_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.customers
  add column if not exists phone text,
  add column if not exists address text,
  add column if not exists city text,
  add column if not exists department text,
  add column if not exists tax_id text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.9 CITY_DISCOUNTS
create table if not exists public.city_discounts (
  id uuid primary key default gen_random_uuid(),
  city text unique not null,
  discount_percentage numeric(5,2) not null default 0.00 check (discount_percentage >= 0 and discount_percentage <= 100),
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.city_discounts
  add column if not exists description text,
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.10 ORDERS
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid references public.customers(id) on delete set null,
  status text not null default 'pendiente',
  order_type text default 'stock',
  operational_status text default 'listo_en_bodega',
  delivery_date date,
  delivery_type text,
  delivery_status text default 'programado',
  delivery_address text,
  contact_phone text,
  driver_id uuid references public.employees(id) on delete set null,
  driver_name text,
  notes text,
  city text,
  city_discount_pct numeric(5,2) default 0.00,
  city_discount_amount numeric(10,2) default 0.00,
  subtotal numeric(12,2) default 0.00,
  total_amount numeric(12,2) default 0.00,
  payment_status text default 'por_cobrar',
  amount_paid numeric(12,2) default 0.00,
  ready_at timestamptz,
  notified_at timestamptz,
  delivered_at timestamptz,
  pickup_person text,
  vehicle_plate text,
  export_doc_number text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.orders
  add column if not exists customer_id uuid references public.customers(id) on delete set null,
  add column if not exists status text not null default 'pendiente',
  add column if not exists order_type text default 'stock',
  add column if not exists operational_status text default 'listo_en_bodega',
  add column if not exists delivery_date date,
  add column if not exists delivery_type text,
  add column if not exists delivery_status text default 'programado',
  add column if not exists delivery_address text,
  add column if not exists contact_phone text,
  add column if not exists driver_id uuid references public.employees(id) on delete set null,
  add column if not exists driver_name text,
  add column if not exists notes text,
  add column if not exists city text,
  add column if not exists city_discount_pct numeric(5,2) default 0.00,
  add column if not exists city_discount_amount numeric(10,2) default 0.00,
  add column if not exists subtotal numeric(12,2) default 0.00,
  add column if not exists total_amount numeric(12,2) default 0.00,
  add column if not exists payment_status text default 'por_cobrar',
  add column if not exists amount_paid numeric(12,2) default 0.00,
  add column if not exists ready_at timestamptz,
  add column if not exists notified_at timestamptz,
  add column if not exists delivered_at timestamptz,
  add column if not exists pickup_person text,
  add column if not exists vehicle_plate text,
  add column if not exists export_doc_number text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- CRÍTICO: el código envía status = 'vendido' además de 'pendiente' y 'cancelado'
do $$ begin
  alter table public.orders drop constraint if exists orders_status_check;
  alter table public.orders
    add constraint orders_status_check
    check (status in ('pendiente', 'vendido', 'en_produccion', 'listo', 'entregado', 'cancelado'));
exception when others then null;
end $$;

-- 2.11 ORDER_ITEMS
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  brick_type_id uuid not null references public.brick_types(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null default 0.00 check (unit_price >= 0),
  created_at timestamptz not null default now()
);

alter table public.order_items
  add column if not exists created_at timestamptz not null default now();

-- 2.12 SALES
create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  customer_id uuid references public.customers(id) on delete set null,
  total_amount numeric(12,2) not null default 0.00 check (total_amount >= 0),
  payment_method text not null default 'efectivo' check (payment_method in ('efectivo', 'transferencia', 'credito')),
  sold_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.sales
  add column if not exists order_id uuid references public.orders(id) on delete set null,
  add column if not exists customer_id uuid references public.customers(id) on delete set null,
  add column if not exists total_amount numeric(12,2) not null default 0.00,
  add column if not exists payment_method text not null default 'efectivo',
  add column if not exists sold_by uuid references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.13 SALE_ITEMS
create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.sales(id) on delete cascade,
  brick_type_id uuid not null references public.brick_types(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_price numeric(10,2) not null default 0.00 check (unit_price >= 0),
  created_at timestamptz not null default now()
);

alter table public.sale_items
  add column if not exists created_at timestamptz not null default now();

-- 2.14 PAYROLL_PERIODS
create table if not exists public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  frequency public.pay_frequency not null default 'mensual',
  start_date date not null,
  end_date date not null,
  status text not null default 'abierto' check (status in ('abierto', 'cerrado', 'pagado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (frequency, start_date, end_date)
);

alter table public.payroll_periods
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.15 PAYROLL_DETAILS
create table if not exists public.payroll_details (
  id uuid primary key default gen_random_uuid(),
  period_id uuid not null references public.payroll_periods(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  base_amount numeric(10,2) not null default 0.00,
  antiquity_bonus numeric(10,2) not null default 0.00,
  frontier_bonus numeric(10,2) not null default 0.00,
  production_bonus numeric(10,2) not null default 0.00,
  total_earned numeric(10,2) generated always as
    (base_amount + antiquity_bonus + frontier_bonus + production_bonus) stored,
  deductions numeric(10,2) not null default 0.00,
  quincena_amount numeric(10,2) not null default 0.00,
  mid_period_advance numeric(10,2) not null default 0.00,
  personal_advances numeric(10,2) not null default 0.00,
  net_pay numeric(10,2) generated always as
    (base_amount + antiquity_bonus + frontier_bonus + production_bonus
     - deductions - mid_period_advance - personal_advances) stored,
  paid boolean not null default false,
  signed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (period_id, employee_id)
);

alter table public.payroll_details
  add column if not exists quincena_amount numeric(10,2) not null default 0.00,
  add column if not exists mid_period_advance numeric(10,2) not null default 0.00,
  add column if not exists personal_advances numeric(10,2) not null default 0.00,
  add column if not exists paid boolean not null default false,
  add column if not exists signed boolean not null default false,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.16 EMPLOYEE_ADVANCES
create table if not exists public.employee_advances (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  period_id uuid references public.payroll_periods(id) on delete set null,
  amount numeric(10,2) not null check (amount > 0),
  advance_date date not null default current_date,
  reason text,
  given_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.employee_advances
  add column if not exists period_id uuid references public.payroll_periods(id) on delete set null,
  add column if not exists reason text,
  add column if not exists given_by uuid references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.17 CASH_LEDGER
create table if not exists public.cash_ledger (
  id uuid primary key default gen_random_uuid(),
  movement_date date not null default current_date,
  description text not null,
  amount numeric(12,2) not null,
  category text not null default 'otro',
  account_type text not null default 'efectivo',
  receipt_number text,
  beneficiary text,
  reference_type text,
  reference_id uuid,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.cash_ledger
  add column if not exists category text not null default 'otro',
  add column if not exists account_type text not null default 'efectivo',
  add column if not exists receipt_number text,
  add column if not exists beneficiary text,
  add column if not exists reference_type text,
  add column if not exists reference_id uuid,
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

do $$ begin
  alter table public.cash_ledger drop constraint if exists cash_ledger_category_check;
  alter table public.cash_ledger
    add constraint cash_ledger_category_check
    check (category in ('planilla', 'anticipo', 'compra_insumo', 'venta', 'combustible', 'mantenimiento', 'flete', 'otro'));
exception when others then null;
end $$;

do $$ begin
  alter table public.cash_ledger drop constraint if exists cash_ledger_account_type_check;
  alter table public.cash_ledger
    add constraint cash_ledger_account_type_check
    check (account_type in ('efectivo', 'banco'));
exception when others then null;
end $$;

-- 2.18 EMPLOYEE_ATTENDANCE
create table if not exists public.employee_attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  date date not null default current_date,
  status text not null default 'presente' check (status in ('presente', 'falta', 'permiso', 'vacaciones')),
  time_in text,
  time_out text,
  hours_worked numeric(5,2) not null default 8.00,
  extra_hours numeric(5,2) not null default 0.00,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, date)
);

alter table public.employee_attendance
  add column if not exists time_in text,
  add column if not exists time_out text,
  add column if not exists hours_worked numeric(5,2) not null default 8.00,
  add column if not exists extra_hours numeric(5,2) not null default 0.00,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.19 EMPLOYEE_SETTLEMENTS
create table if not exists public.employee_settlements (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  settlement_date date not null default current_date,
  reason text not null check (reason in ('renuncia', 'despido', 'fin_contrato', 'otro')),
  base_salary numeric(10,2) not null default 0.00,
  time_worked_months numeric(5,2) not null default 0.00,
  severance_pay numeric(10,2) not null default 0.00,
  vacation_pay numeric(10,2) not null default 0.00,
  christmas_bonus_pay numeric(10,2) not null default 0.00,
  other_deductions numeric(10,2) not null default 0.00,
  total_amount numeric(10,2) generated always as (severance_pay + vacation_pay + christmas_bonus_pay - other_deductions) stored,
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.employee_settlements
  add column if not exists notes text,
  add column if not exists created_by uuid references public.profiles(id) on delete set null,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.20 HORNO_CYCLES
create table if not exists public.horno_cycles (
  id uuid primary key default gen_random_uuid(),
  folio text not null,
  horno_number text not null,
  fecha_ingreso date not null default current_date,
  hora_ingreso text not null default '08:00',
  brick_type_id uuid not null references public.brick_types(id) on delete restrict,
  cantidad_ingreso integer not null default 1 check (cantidad_ingreso > 0),
  items jsonb not null default '[]'::jsonb,
  quemador_id uuid not null references public.employees(id) on delete restrict,
  combustible text,
  combustible_cantidad numeric(10,2) default 0.00,
  temperatura_estimada numeric(6,2),
  status text not null default 'cargando'
    check (status in ('cargando', 'en_quema', 'enfriando', 'deshorne', 'finalizado', 'disponible')),
  fecha_salida date,
  hora_salida text,
  cantidad_salida_primera integer default 0 check (cantidad_salida_primera >= 0),
  cantidad_salida_segunda integer default 0 check (cantidad_salida_segunda >= 0),
  cantidad_merma integer default 0 check (cantidad_merma >= 0),
  total_salida integer default 0 check (total_salida >= 0),
  rendimiento_pct numeric(5,2),
  merma_pct numeric(5,2),
  supervisor text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.horno_cycles
  add column if not exists items jsonb not null default '[]'::jsonb,
  add column if not exists combustible text,
  add column if not exists combustible_cantidad numeric(10,2) default 0.00,
  add column if not exists temperatura_estimada numeric(6,2),
  add column if not exists fecha_salida date,
  add column if not exists hora_salida text,
  add column if not exists cantidad_salida_primera integer default 0,
  add column if not exists cantidad_salida_segunda integer default 0,
  add column if not exists cantidad_merma integer default 0,
  add column if not exists total_salida integer default 0,
  add column if not exists rendimiento_pct numeric(5,2),
  add column if not exists merma_pct numeric(5,2),
  add column if not exists supervisor text,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.21 PATIO_DESPACHOS
create table if not exists public.patio_despachos (
  id uuid primary key default gen_random_uuid(),
  folio text not null,
  fecha date not null default current_date,
  hora_ingreso text not null default '08:00',
  hora_salida text,
  cliente_id uuid references public.customers(id) on delete set null,
  cliente_nombre text not null,
  placa_camion text not null,
  chofer_nombre text not null,
  chofer_telefono text,
  tipo_retiro text not null default 'cliente_recojo' check (tipo_retiro in ('cliente_recojo', 'transporte_planta')),
  bahia_carga text not null default 'Bahía 1',
  items jsonb not null default '[]'::jsonb,
  total_unidades integer not null default 0 check (total_unidades >= 0),
  cuadrilla_estibadores text,
  estado text not null default 'en_carguio' check (estado in ('en_carguio', 'despachado', 'anulado')),
  order_id uuid references public.orders(id) on delete set null,
  encargado_patio text not null default '',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.patio_despachos
  add column if not exists hora_salida text,
  add column if not exists cliente_id uuid references public.customers(id) on delete set null,
  add column if not exists chofer_telefono text,
  add column if not exists items jsonb not null default '[]'::jsonb,
  add column if not exists total_unidades integer not null default 0,
  add column if not exists cuadrilla_estibadores text,
  add column if not exists order_id uuid references public.orders(id) on delete set null,
  add column if not exists notes text,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

-- 2.22 SYSTEM_OBSERVATIONS
create table if not exists public.system_observations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  user_id uuid,
  user_name text not null,
  user_email text not null,
  user_role text not null default 'admin',
  route text not null,
  category text not null default 'Sugerencia',
  title text not null,
  description text not null,
  status text not null default 'pendiente',
  admin_notes text,
  resolved_at timestamptz
);

alter table public.system_observations
  add column if not exists status text not null default 'pendiente',
  add column if not exists admin_notes text,
  add column if not exists resolved_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- 2.23 SYSTEM_AUDIT_LOGS (Inmutable / Append-Only)
create table if not exists public.system_audit_logs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  user_id text not null,
  user_name text not null,
  user_email text not null,
  user_role text not null,
  action text not null check (action in (
    'CREATE', 'UPDATE', 'DELETE', 'LOGIN_SUCCESS', 'LOGIN_FAILED', 'LOGOUT',
    'SECURITY_ALERT', 'EXPORT_DATA', 'STOCK_ADJUSTMENT', 'ROLE_CHANGE'
  )),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  module text not null,
  entity_id text,
  description text not null,
  details jsonb not null default '{}'::jsonb,
  ip_address text
);

-- ========== 3. ÍNDICES DE RENDIMIENTO ==========
create index if not exists idx_production_date on public.production_batches(production_date);
create index if not exists idx_inventory_movements_type on public.inventory_movements(brick_type_id, movement_type);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_operational_status on public.orders(operational_status);
create index if not exists idx_orders_ready_at on public.orders(ready_at);
create index if not exists idx_orders_delivery_status on public.orders(delivery_status);
create index if not exists idx_orders_delivery_type on public.orders(delivery_type);
create index if not exists idx_payroll_periods_dates on public.payroll_periods(frequency, start_date, end_date);
create index if not exists idx_cash_ledger_date on public.cash_ledger(movement_date);
create index if not exists idx_cash_ledger_account_type on public.cash_ledger(account_type);
create index if not exists idx_cash_ledger_category on public.cash_ledger(category);
create index if not exists idx_attendance_date on public.employee_attendance(date);
create index if not exists idx_horno_cycles_fecha on public.horno_cycles(fecha_ingreso desc);
create index if not exists idx_horno_cycles_status on public.horno_cycles(status);
create index if not exists idx_patio_despachos_fecha on public.patio_despachos(fecha desc);
create index if not exists idx_patio_despachos_estado on public.patio_despachos(estado);
create index if not exists idx_system_observations_created_at on public.system_observations(created_at desc);
create index if not exists idx_audit_logs_created_at on public.system_audit_logs(created_at desc);
create index if not exists idx_audit_logs_module_severity on public.system_audit_logs(module, severity);

-- ========== 4. TRIGGERS DE NEGOCIO E INMUTABILIDAD ==========

create or replace function public.apply_inventory_movement()
returns trigger as $$
begin
  if new.movement_type = 'entrada' then
    if new.to_location is not null then
      insert into public.inventory_stock (brick_type_id, location, quantity)
      values (new.brick_type_id, new.to_location, new.quantity)
      on conflict (brick_type_id, location)
      do update set quantity = public.inventory_stock.quantity + new.quantity;
    end if;
  elsif new.movement_type = 'salida' then
    if new.from_location is not null then
      update public.inventory_stock
      set quantity = greatest(0, quantity - new.quantity)
      where brick_type_id = new.brick_type_id and location = new.from_location;
    end if;
  elsif new.movement_type = 'traslado' then
    if new.from_location is not null and new.to_location is not null then
      update public.inventory_stock
      set quantity = greatest(0, quantity - new.quantity)
      where brick_type_id = new.brick_type_id and location = new.from_location;

      insert into public.inventory_stock (brick_type_id, location, quantity)
      values (new.brick_type_id, new.to_location, new.quantity)
      on conflict (brick_type_id, location)
      do update set quantity = public.inventory_stock.quantity + new.quantity;
    end if;
  end if;
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_inventory_movement on public.inventory_movements;
create trigger trg_inventory_movement
after insert on public.inventory_movements
for each row execute function public.apply_inventory_movement();

create or replace function public.prevent_audit_log_mutation()
returns trigger as $$
begin
  raise exception 'Violación de seguridad: los registros de auditoría en system_audit_logs son inmutables (no se permite UPDATE ni DELETE).';
end;
$$ language plpgsql;

drop trigger if exists trg_immutable_audit_logs on public.system_audit_logs;
create trigger trg_immutable_audit_logs
before update or delete on public.system_audit_logs
for each row execute function public.prevent_audit_log_mutation();

-- ========== 5. PERMISOS EXPLÍCITOS (GRANT) Y RLS COMPLETO (CRUD) ==========

grant usage on schema public to authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant all privileges on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;

create or replace function public.has_any_role(allowed_roles text[])
returns boolean as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
    and role::text = any(allowed_roles)
  );
$$ language sql security definer stable;

-- Habilitar RLS en todas las tablas
alter table public.profiles enable row level security;
alter table public.employees enable row level security;
alter table public.brick_types enable row level security;
alter table public.production_batches enable row level security;
alter table public.production_batch_employees enable row level security;
alter table public.inventory_stock enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.customers enable row level security;
alter table public.city_discounts enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_details enable row level security;
alter table public.employee_advances enable row level security;
alter table public.cash_ledger enable row level security;
alter table public.employee_attendance enable row level security;
alter table public.employee_settlements enable row level security;
alter table public.horno_cycles enable row level security;
alter table public.patio_despachos enable row level security;
alter table public.system_observations enable row level security;
alter table public.system_audit_logs enable row level security;

-- 5.1 PROFILES
drop policy if exists "Read own or admin profiles" on public.profiles;
create policy "Read own or admin profiles" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_any_role(array['superadmin', 'admin']));

drop policy if exists "Superadmin manage profiles" on public.profiles;
create policy "Superadmin manage profiles" on public.profiles
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

-- 5.2 EMPLOYEES
drop policy if exists "Auth read employees" on public.employees;
create policy "Auth read employees" on public.employees
  for select to authenticated using (true);

drop policy if exists "Manage employees" on public.employees;
create policy "Manage employees" on public.employees
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

-- 5.3 BRICK_TYPES
drop policy if exists "Auth read brick_types" on public.brick_types;
create policy "Auth read brick_types" on public.brick_types
  for select to authenticated using (true);

drop policy if exists "Manage brick_types" on public.brick_types;
create policy "Manage brick_types" on public.brick_types
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']));

-- 5.4 PRODUCTION_BATCHES & PRODUCTION_BATCH_EMPLOYEES
drop policy if exists "Auth read batches" on public.production_batches;
create policy "Auth read batches" on public.production_batches
  for select to authenticated using (true);

drop policy if exists "Produccion manage batches" on public.production_batches;
create policy "Produccion manage batches" on public.production_batches
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']));

drop policy if exists "Production batch employees access" on public.production_batch_employees;
create policy "Production batch employees access" on public.production_batch_employees
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']));

-- 5.5 INVENTORY_STOCK & INVENTORY_MOVEMENTS
drop policy if exists "Auth read inventory_stock" on public.inventory_stock;
create policy "Auth read inventory_stock" on public.inventory_stock
  for select to authenticated using (true);

drop policy if exists "Manage inventory_stock" on public.inventory_stock;
create policy "Manage inventory_stock" on public.inventory_stock
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion', 'entrega_recepcion', 'cajero', 'ventas']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion', 'entrega_recepcion', 'cajero', 'ventas']));

drop policy if exists "Inventory movements read" on public.inventory_movements;
create policy "Inventory movements read" on public.inventory_movements
  for select to authenticated using (true);

drop policy if exists "Inventory movements insert" on public.inventory_movements;
drop policy if exists "Inventory movements manage" on public.inventory_movements;
create policy "Inventory movements manage" on public.inventory_movements
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion', 'entrega_recepcion', 'cajero', 'ventas']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion', 'entrega_recepcion', 'cajero', 'ventas']));

-- 5.6 CUSTOMERS & CITY_DISCOUNTS
drop policy if exists "Sales read customers" on public.customers;
create policy "Sales read customers" on public.customers
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));

drop policy if exists "Read city discounts" on public.city_discounts;
create policy "Read city discounts" on public.city_discounts
  for select to authenticated using (true);

drop policy if exists "Admin manage city discounts" on public.city_discounts;
create policy "Admin manage city discounts" on public.city_discounts
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

-- 5.7 ORDERS, ORDER_ITEMS, SALES, SALE_ITEMS
drop policy if exists "Orders access" on public.orders;
create policy "Orders access" on public.orders
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));

drop policy if exists "Order items access" on public.order_items;
create policy "Order items access" on public.order_items
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));

drop policy if exists "Sales read access" on public.sales;
drop policy if exists "Ventas insert sales" on public.sales;
drop policy if exists "Sales full access" on public.sales;
create policy "Sales full access" on public.sales
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));

drop policy if exists "Sale items access" on public.sale_items;
create policy "Sale items access" on public.sale_items
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas', 'entrega_recepcion']));

-- 5.8 PAYROLL_PERIODS, PAYROLL_DETAILS, EMPLOYEE_ADVANCES, ATTENDANCE, SETTLEMENTS
drop policy if exists "Admin payroll periods access" on public.payroll_periods;
create policy "Admin payroll periods access" on public.payroll_periods
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

drop policy if exists "Admin payroll access" on public.payroll_details;
create policy "Admin payroll access" on public.payroll_details
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

drop policy if exists "Admin advances access" on public.employee_advances;
create policy "Admin advances access" on public.employee_advances
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

drop policy if exists "Auth read attendance" on public.employee_attendance;
drop policy if exists "Auth insert attendance" on public.employee_attendance;
drop policy if exists "Auth update attendance" on public.employee_attendance;
drop policy if exists "Attendance full access" on public.employee_attendance;
create policy "Attendance full access" on public.employee_attendance
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']));

drop policy if exists "Admin read settlements" on public.employee_settlements;
drop policy if exists "Admin insert settlements" on public.employee_settlements;
drop policy if exists "Admin settlements access" on public.employee_settlements;
create policy "Admin settlements access" on public.employee_settlements
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin']))
  with check (public.has_any_role(array['superadmin', 'admin']));

-- 5.9 CASH_LEDGER
drop policy if exists "Cash ledger access" on public.cash_ledger;
create policy "Cash ledger access" on public.cash_ledger
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas']))
  with check (public.has_any_role(array['superadmin', 'admin', 'cajero', 'ventas']));

-- 5.10 HORNO_CYCLES & PATIO_DESPACHOS
drop policy if exists "Horno cycles read" on public.horno_cycles;
create policy "Horno cycles read" on public.horno_cycles
  for select to authenticated using (true);

drop policy if exists "Horno cycles write" on public.horno_cycles;
create policy "Horno cycles write" on public.horno_cycles
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']))
  with check (public.has_any_role(array['superadmin', 'admin', 'ing_produccion', 'produccion']));

drop policy if exists "Patio despachos read" on public.patio_despachos;
create policy "Patio despachos read" on public.patio_despachos
  for select to authenticated using (true);

drop policy if exists "Patio despachos write" on public.patio_despachos;
create policy "Patio despachos write" on public.patio_despachos
  for all to authenticated
  using (public.has_any_role(array['superadmin', 'admin', 'entrega_recepcion', 'ing_produccion', 'cajero', 'ventas']))
  with check (public.has_any_role(array['superadmin', 'admin', 'entrega_recepcion', 'ing_produccion', 'cajero', 'ventas']));

-- 5.11 SYSTEM_OBSERVATIONS
drop policy if exists "Permitir insertar observaciones a usuarios autenticados" on public.system_observations;
create policy "Permitir insertar observaciones a usuarios autenticados" on public.system_observations
  for insert to authenticated with check (true);

drop policy if exists "Permitir lectura de observaciones" on public.system_observations;
create policy "Permitir lectura de observaciones" on public.system_observations
  for select to authenticated using (true);

drop policy if exists "Superadmin update observations" on public.system_observations;
create policy "Superadmin update observations" on public.system_observations
  for update to authenticated
  using (public.has_any_role(array['superadmin']))
  with check (public.has_any_role(array['superadmin']));

drop policy if exists "Superadmin delete observations" on public.system_observations;
create policy "Superadmin delete observations" on public.system_observations
  for delete to authenticated
  using (public.has_any_role(array['superadmin']));

-- 5.12 SYSTEM_AUDIT_LOGS
drop policy if exists "Auth insert audit logs" on public.system_audit_logs;
create policy "Auth insert audit logs" on public.system_audit_logs
  for insert to authenticated with check (true);

drop policy if exists "Superadmin read audit logs" on public.system_audit_logs;
create policy "Superadmin read audit logs" on public.system_audit_logs
  for select to authenticated
  using (public.has_any_role(array['superadmin']));

-- ========== 6. LIMPIEZA DE CACHÉ DE ESQUEMA POSTGREST ==========
NOTIFY pgrst, 'reload schema';
