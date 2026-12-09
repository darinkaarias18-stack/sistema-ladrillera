-- =================================================================
-- ERP PLANTA INDUSTRIAL INCEGUA S.R.L. - MIGRACIÓN 010
-- Libro de Compra y Venta (/caja): Categorías Pago a Diaristas y Pago a Ayudantes
-- =================================================================

do $$ begin
  alter table public.cash_ledger drop constraint if exists cash_ledger_category_check;
  alter table public.cash_ledger
    add constraint cash_ledger_category_check
    check (category in (
      'planilla',
      'anticipo',
      'pago_diaristas',
      'pago_ayudantes',
      'compra_insumo',
      'venta',
      'combustible',
      'mantenimiento',
      'flete',
      'otro'
    ));
exception when others then null;
end $$;
