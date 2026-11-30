import {
  Employee,
  BrickType,
  ProductionBatch,
  InventoryStock,
  Customer,
  Order,
  Sale,
  PayrollPeriod,
  PayrollDetail,
  CashLedgerEntry,
  Profile,
  HornoCycle,
  PatioDespacho,
  CityDiscount
} from "@/types/database.types";

export const INITIAL_PROFILES: Profile[] = [];

export const INITIAL_EMPLOYEES: Employee[] = [];

export const INITIAL_BRICK_TYPES: BrickType[] = [
  { id: "brick-1", name: "Ladrillo 6H Normal de 1ra", dimensions: "24x12x10 cm", weight_kg: 2.6, sale_price: 1.80, estimated_cost: 1.10, active: true, image_url: "/images/catalog/brick-1.jpg" },
  { id: "brick-2", name: "Ladrillo 6H Normal de 2da", dimensions: "24x12x10 cm", weight_kg: 2.5, sale_price: 1.50, estimated_cost: 0.90, active: true, image_url: "/images/catalog/brick-2.jpg" },
  { id: "brick-3", name: "Ladrillo 6H 25CM de 1ra", dimensions: "25x12x10 cm", weight_kg: 2.8, sale_price: 1.90, estimated_cost: 1.15, active: true, image_url: "/images/catalog/brick-3.jpg" },
  { id: "brick-4", name: "Ladrillo 6H 25CM de 2da", dimensions: "25x12x10 cm", weight_kg: 2.7, sale_price: 1.60, estimated_cost: 0.95, active: true, image_url: "/images/catalog/brick-4.jpg" },
  { id: "brick-5", name: "Ladrillo 6H Cuadrado de 1ra", dimensions: "20x20x10 cm", weight_kg: 3.2, sale_price: 2.10, estimated_cost: 1.30, active: true, image_url: "/images/catalog/brick-5.jpg" },
  { id: "brick-6", name: "Ladrillo 6H Cuadrado de 2da", dimensions: "20x20x10 cm", weight_kg: 3.1, sale_price: 1.75, estimated_cost: 1.05, active: true, image_url: "/images/catalog/brick-6.jpg" },
  { id: "brick-7", name: "Ladrillo 6H Cuadrado Partido", dimensions: "20x10x10 cm", weight_kg: 1.6, sale_price: 1.20, estimated_cost: 0.70, active: true, image_url: "/images/catalog/brick-7.jpg" },
  { id: "brick-8", name: "Ladrillo Grande Rep de Hornos", dimensions: "30x15x10 cm", weight_kg: 4.5, sale_price: 2.80, estimated_cost: 1.70, active: true, image_url: "/images/catalog/brick-8.jpg" },
  { id: "brick-9", name: "Ladrillo 2H de 1ra", dimensions: "24x12x6 cm", weight_kg: 1.8, sale_price: 1.40, estimated_cost: 0.85, active: true, image_url: "/images/catalog/brick-9.jpg" },
  { id: "brick-10", name: "Ladrillo 2H de 2da", dimensions: "24x12x6 cm", weight_kg: 1.7, sale_price: 1.15, estimated_cost: 0.70, active: true, image_url: "/images/catalog/brick-10.jpg" },
  { id: "brick-11", name: "Adobitos Maquina", dimensions: "22x10x5 cm", weight_kg: 1.5, sale_price: 0.90, estimated_cost: 0.50, active: true, image_url: "/images/catalog/brick-11.jpg" },
  { id: "brick-12", name: "Adobitos Manual", dimensions: "22x10x5 cm", weight_kg: 1.4, sale_price: 0.80, estimated_cost: 0.45, active: true, image_url: "/images/catalog/brick-12.jpg" },
  { id: "brick-13", name: "Piso o Tojo", dimensions: "20x20x3 cm", weight_kg: 1.9, sale_price: 2.20, estimated_cost: 1.35, active: true, image_url: "/images/catalog/brick-13.jpg" },
  { id: "brick-14", name: "Bota Agua Casa", dimensions: "24x12x8 cm", weight_kg: 2.2, sale_price: 1.70, estimated_cost: 1.00, active: true, image_url: "/images/catalog/brick-14.jpg" },
  { id: "brick-15", name: "Celosias Estrella", dimensions: "20x20x8 cm", weight_kg: 2.5, sale_price: 3.50, estimated_cost: 2.10, active: true, image_url: "/images/catalog/brick-15.jpg" },
  { id: "brick-16", name: "Trabas", dimensions: "24x12x5 cm", weight_kg: 1.6, sale_price: 1.30, estimated_cost: 0.75, active: true, image_url: "/images/catalog/brick-16.jpg" },
  { id: "brick-17", name: "Tejas", dimensions: "40x20 cm", weight_kg: 2.3, sale_price: 2.50, estimated_cost: 1.50, active: true, image_url: "/images/catalog/brick-17.jpg" },
];

export const INITIAL_INVENTORY_STOCK: InventoryStock[] = [];

export const INITIAL_PRODUCTION_BATCHES: ProductionBatch[] = [];

export const INITIAL_CITY_DISCOUNTS: CityDiscount[] = [
  { id: "cd-1", city: "Santa Cruz", discount_percentage: 0, description: "Tarifa estándar local de fábrica", active: true },
  { id: "cd-2", city: "Montero", discount_percentage: 5, description: "Descuento regional Zona Norte", active: true },
  { id: "cd-3", city: "Warnes", discount_percentage: 8, description: "Convenio Parque Industrial", active: true },
  { id: "cd-4", city: "Cotoca", discount_percentage: 4, description: "Ruta Este / Santuario", active: true },
  { id: "cd-5", city: "La Paz", discount_percentage: 10, description: "Compensación flete larga distancia", active: true },
  { id: "cd-6", city: "Cochabamba", discount_percentage: 6, description: "Descuento distribuidor Valle", active: true },
  { id: "cd-7", city: "El Alto", discount_percentage: 10, description: "Distribución Altiplano", active: true },
  { id: "cd-8", city: "Tarija", discount_percentage: 7, description: "Zona Sur", active: true },
];

export const INITIAL_CUSTOMERS: Customer[] = [];

export const INITIAL_SALES: Sale[] = [];

export const INITIAL_PAYROLL_PERIODS: PayrollPeriod[] = [];

export const INITIAL_PAYROLL_DETAILS: PayrollDetail[] = [];

export const INITIAL_CASH_LEDGER: CashLedgerEntry[] = [];

export const INITIAL_ORDERS: Order[] = [];

export const INITIAL_HORNO_CYCLES: HornoCycle[] = [];

export const INITIAL_PATIO_DESPACHOS: PatioDespacho[] = [];
