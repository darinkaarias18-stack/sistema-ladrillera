-- Agregar columna phone (número de contacto) a la tabla employees
alter table public.employees
  add column if not exists phone text;
