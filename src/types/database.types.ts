export type UserRole = 
  | 'superadmin' 
  | 'admin' 
  | 'cajero' 
  | 'entrega_recepcion' 
  | 'ing_produccion' 
  | 'produccion' 
  | 'ventas';

export type PayFrequency = 'semanal' | 'quincenal' | 'mensual';

export type ContractType = 'fijo' | 'destajo' | 'temporal';

export type ProductionStatus = 'verde' | 'secando' | 'horno' | 'terminado' | 'descartado' | 'en_proceso';

export type InventoryLocation = 'patio_secado' | 'horno' | 'bodega_terminado';

export type MovementType = 'entrada' | 'salida' | 'traslado' | 'ajuste';

export type OrderStatus = 'pendiente' | 'vendido' | 'cancelado';

export type PaymentMethod = 'efectivo' | 'transferencia' | 'credito';

export type PayrollStatus = 'abierto' | 'cerrado' | 'pagado';

export type CashCategory = 
  | 'planilla' 
  | 'anticipo' 
  | 'pago_diaristas'
  | 'pago_ayudantes'
  | 'compra_insumo' 
  | 'venta' 
  | 'combustible' 
  | 'mantenimiento' 
  | 'flete'
  | 'otro';

export type CashAccountType = 'efectivo' | 'banco';

export interface Profile {
  id: string;
  full_name: string;
  role: UserRole;
  email?: string;
  position?: string;
  whatsapp?: string;
  allowed_modules?: string[];
  created_at: string;
}

export interface Employee {
  id: string;
  full_name: string;
  document_id: string;
  phone?: string;
  position: string;
  hire_date: string;
  contract_type: ContractType;
  pay_frequency: PayFrequency;
  base_salary: number;
  rate_per_thousand: number;
  antiquity_bonus_pct: number;
  frontier_bonus: number;
  active: boolean;
  created_at?: string;
}

export interface BrickType {
  id: string;
  name: string;
  dimensions?: string;
  weight_kg?: number;
  sale_price: number;
  estimated_cost?: number;
  active: boolean;
  image_url?: string;
}

export interface ProductionBatch {
  id: string;
  production_date: string;
  brick_type_id: string;
  operator_id: string;
  shift: 'mañana' | 'tarde' | 'extra';
  quantity_produced: number;
  status: ProductionStatus;
  folio_number?: string;
  horno?: string;
  hora_vaciado?: string;
  sector_asignado?: string;
  supervisor_id?: string;
  notes?: string;
  created_at?: string;
  // Joins opcionales
  brick_type?: BrickType;
  operator?: Employee;
  crew_ids?: string[];
}

export interface InventoryStock {
  id: string;
  brick_type_id: string;
  location: InventoryLocation;
  quantity: number;
  brick_type?: BrickType;
}

export interface InventoryMovement {
  id: string;
  brick_type_id: string;
  movement_type: MovementType;
  quantity: number;
  from_location?: InventoryLocation | null;
  to_location?: InventoryLocation | null;
  reference_id?: string;
  reference_type?: string;
  created_by?: string;
  created_at: string;
  brick_type?: BrickType;
}

export interface Customer {
  id: string;
  name: string;
  phone?: string;
  address?: string;
  city?: string;
  department?: string;
  tax_id?: string;
  created_at?: string;
}

export interface CityDiscount {
  id: string;
  city: string;
  discount_percentage: number; // e.g. 5 para 5%
  description?: string;
  active: boolean;
}

export interface OrderItem {
  id: string;
  order_id: string;
  brick_type_id: string;
  quantity: number;
  unit_price: number;
  brick_type?: BrickType;
}

export type DeliveryStatus = 'programado' | 'en_ruta' | 'entregado' | 'cancelado';
export type DeliveryType = 'fabrica' | 'obra' | 'exportacion' | 'envio' | 'recojo';
export type OrderPaymentStatus = 'pagado' | 'anticipo' | 'por_cobrar';
export type OrderFulfillmentType = 'stock' | 'contra_produccion';
export type OrderOperationalStatus = 'por_producir' | 'listo_en_bodega' | 'entregado' | 'cancelado';

export interface Order {
  id: string;
  customer_id?: string;
  status: OrderStatus;
  order_type?: OrderFulfillmentType;
  operational_status?: OrderOperationalStatus;
  delivery_date?: string;
  delivery_type?: DeliveryType;
  delivery_status?: DeliveryStatus;
  delivery_address?: string;
  contact_phone?: string;
  driver_id?: string;
  notes?: string;
  city?: string;
  city_discount_pct?: number;
  city_discount_amount?: number;
  subtotal?: number;
  total_amount?: number;
  payment_status?: OrderPaymentStatus;
  amount_paid?: number;
  ready_at?: string;
  notified_at?: string;
  delivered_at?: string;
  pickup_person?: string;
  vehicle_plate?: string;
  driver_name?: string;
  export_doc_number?: string;
  created_at: string;
  customer?: Customer;
  items?: OrderItem[];
  driver?: Employee;
}

export interface SaleItem {
  id: string;
  sale_id: string;
  brick_type_id: string;
  quantity: number;
  unit_price: number;
  brick_type?: BrickType;
}

export interface Sale {
  id: string;
  order_id?: string;
  customer_id?: string;
  total_amount: number;
  payment_method: PaymentMethod;
  sold_by?: string;
  created_at: string;
  customer?: Customer;
  items?: SaleItem[];
}

export interface PayrollPeriod {
  id: string;
  frequency: PayFrequency;
  start_date: string;
  end_date: string;
  status: PayrollStatus;
  created_at?: string;
}

export interface PayrollDetail {
  id: string;
  period_id: string;
  employee_id: string;
  base_amount: number;
  antiquity_bonus: number;
  frontier_bonus: number;
  production_bonus: number;
  total_earned: number;
  deductions: number;
  quincena_amount?: number;
  mid_period_advance: number;
  personal_advances: number;
  net_pay: number;
  paid: boolean;
  signed: boolean;
  employee?: Employee;
  period?: PayrollPeriod;
}

export interface EmployeeAdvance {
  id: string;
  employee_id: string;
  period_id?: string;
  amount: number;
  advance_date: string;
  reason?: string;
  given_by?: string;
  created_at?: string;
  employee?: Employee;
}

export interface CashLedgerEntry {
  id: string;
  movement_date: string;
  description: string;
  amount: number; // positivo = ingreso, negativo = egreso
  category: CashCategory;
  account_type?: CashAccountType;
  receipt_number?: string;
  beneficiary?: string;
  reference_type?: string;
  reference_id?: string;
  created_by?: string;
  created_at?: string;
}

export type AttendanceStatus = 'presente' | 'falta' | 'permiso' | 'vacaciones';

export interface EmployeeAttendance {
  id: string;
  employee_id: string;
  date: string;
  status: AttendanceStatus;
  time_in?: string;
  time_out?: string;
  hours_worked: number;
  extra_hours: number;
  notes?: string;
  created_at?: string;
  employee?: Employee;
}

export type SettlementReason = 'renuncia' | 'despido' | 'fin_contrato' | 'otro';

export interface EmployeeSettlement {
  id: string;
  employee_id: string;
  settlement_date: string;
  reason: SettlementReason;
  base_salary: number;
  time_worked_months: number;
  severance_pay: number;
  vacation_pay: number;
  christmas_bonus_pay: number;
  other_deductions: number;
  total_amount: number;
  notes?: string;
  created_by?: string;
  created_at?: string;
  employee?: Employee;
}

export type HornoStatus = 'cargando' | 'en_quema' | 'enfriando' | 'deshorne' | 'finalizado' | 'disponible';

export interface HornoCycleItem {
  brick_type_id: string;
  brick_name?: string;
  cantidad_ingreso: number;
  cantidad_salida_primera?: number;
  cantidad_salida_segunda?: number;
  cantidad_merma?: number;
}

export interface HornoCycle {
  id: string;
  folio: string;
  horno_number: string;
  fecha_ingreso: string;
  hora_ingreso: string;
  brick_type_id: string;
  cantidad_ingreso: number;
  items?: HornoCycleItem[];
  quemador_id: string;
  combustible?: string;
  combustible_cantidad?: number;
  temperatura_estimada?: number;
  status: HornoStatus;
  fecha_salida?: string;
  hora_salida?: string;
  cantidad_salida_primera?: number;
  cantidad_salida_segunda?: number;
  cantidad_merma?: number;
  total_salida?: number;
  rendimiento_pct?: number;
  merma_pct?: number;
  supervisor?: string;
  notes?: string;
  created_at: string;
  brick_type?: BrickType;
  quemador?: Employee;
}

export type PatioDespachoEstado = 'en_carguio' | 'despachado' | 'anulado';
export type PatioTipoRetiro = 'cliente_recojo' | 'transporte_planta';

export interface PatioDespachoItem {
  brick_type_id: string;
  brick_name: string;
  cantidad: number;
}

export interface PatioDespacho {
  id: string;
  folio: string;
  fecha: string;
  hora_ingreso: string;
  hora_salida?: string;
  cliente_id?: string;
  cliente_nombre: string;
  placa_camion: string;
  chofer_nombre: string;
  chofer_telefono?: string;
  tipo_retiro: PatioTipoRetiro;
  bahia_carga: string;
  items: PatioDespachoItem[];
  total_unidades: number;
  cuadrilla_estibadores?: string;
  estado: PatioDespachoEstado;
  order_id?: string;
  encargado_patio: string;
  notes?: string;
  created_at: string;
}

export type AuditActionType =
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED'
  | 'LOGOUT'
  | 'SECURITY_ALERT'
  | 'EXPORT_DATA'
  | 'STOCK_ADJUSTMENT'
  | 'ROLE_CHANGE';

export type AuditSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_role: UserRole;
  action: AuditActionType;
  severity: AuditSeverity;
  module: string;
  entity_id?: string;
  description: string;
  details?: Record<string, unknown> | object;
  ip_address?: string;
}

