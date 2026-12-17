import {
  Employee,
  BrickType,
  ProductionBatch,
  InventoryStock,
  InventoryMovement,
  Customer,
  Order,
  Sale,
  PayrollPeriod,
  PayrollDetail,
  EmployeeAdvance,
  CashLedgerEntry,
  UserRole,
  InventoryLocation,
  MovementType,
  EmployeeAttendance,
  EmployeeSettlement,
  DeliveryStatus,
  HornoCycle,
  HornoCycleItem,
  HornoStatus,
  PatioDespacho,
  PatioDespachoEstado,
  CityDiscount
} from "@/types/database.types";
import {
  INITIAL_EMPLOYEES,
  INITIAL_BRICK_TYPES,
  INITIAL_INVENTORY_STOCK,
  INITIAL_PRODUCTION_BATCHES,
  INITIAL_CUSTOMERS,
  INITIAL_SALES,
  INITIAL_PAYROLL_PERIODS,
  INITIAL_PAYROLL_DETAILS,
  INITIAL_CASH_LEDGER,
  INITIAL_ORDERS,
  INITIAL_HORNO_CYCLES,
  INITIAL_PATIO_DESPACHOS,
  INITIAL_CITY_DISCOUNTS
} from "./mock-data";
import { getTodayDateString } from "./dates";
import { AuditLogger } from "./audit-logger";
import { supabaseSync } from "./supabase-sync";
import { getBrickImageUrl } from "./brick-images";

function genUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

class MemoryStore {
  private employees: Employee[] = [...INITIAL_EMPLOYEES];
  private brickTypes: BrickType[] = [...INITIAL_BRICK_TYPES];
  private stock: InventoryStock[] = [...INITIAL_INVENTORY_STOCK];
  private movements: InventoryMovement[] = [];
  private batches: ProductionBatch[] = [...INITIAL_PRODUCTION_BATCHES];
  private customers: Customer[] = [...INITIAL_CUSTOMERS];
  private orders: Order[] = [...INITIAL_ORDERS];
  private sales: Sale[] = [...INITIAL_SALES];
  private payrollPeriods: PayrollPeriod[] = [...INITIAL_PAYROLL_PERIODS];
  private payrollDetails: PayrollDetail[] = [...INITIAL_PAYROLL_DETAILS];
  private advances: EmployeeAdvance[] = [];
  private cashLedger: CashLedgerEntry[] = [...INITIAL_CASH_LEDGER];
  private attendances: EmployeeAttendance[] = [];
  private settlements: EmployeeSettlement[] = [];
  private hornoCycles: HornoCycle[] = [...INITIAL_HORNO_CYCLES];
  private patioDespachos: PatioDespacho[] = [...INITIAL_PATIO_DESPACHOS];
  private cityDiscounts: CityDiscount[] = [...INITIAL_CITY_DISCOUNTS];
  private currentUserRole: UserRole = "superadmin";

  constructor() {
    this.initEmployees();
    this.initPayrollDetails();
    this.initCustomers();
    this.initBatches();
    this.initBrickTypes();
    this.initCachedModules();

    // Sincronizar automáticamente con Supabase en el navegador sin demora inicial
    if (typeof window !== "undefined") {
      queueMicrotask(() => {
        supabaseSync.pullFromSupabase();
      });
    }
  }

  private loadCachedList<T>(key: string): T[] | null {
    if (typeof window === "undefined") return null;
    try {
      const saved = localStorage.getItem(key);
      if (!saved) return null;
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  private saveCachedList(key: string, value: unknown) {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  private initCachedModules() {
    const stock = this.loadCachedList<InventoryStock>("erp_inventory_stock");
    if (stock) this.stock = stock;

    const movements = this.loadCachedList<InventoryMovement>("erp_inventory_movements");
    if (movements) this.movements = movements;

    const orders = this.loadCachedList<Order>("erp_orders");
    if (orders) this.orders = orders;

    const sales = this.loadCachedList<Sale>("erp_sales");
    if (sales) this.sales = sales;

    const periods = this.loadCachedList<PayrollPeriod>("erp_payroll_periods");
    if (periods) this.payrollPeriods = periods;

    const advances = this.loadCachedList<EmployeeAdvance>("erp_employee_advances");
    if (advances) this.advances = advances;

    const cash = this.loadCachedList<CashLedgerEntry>("erp_cash_ledger");
    if (cash) this.cashLedger = cash;

    const attendance = this.loadCachedList<EmployeeAttendance>("erp_employee_attendance");
    if (attendance) this.attendances = attendance;

    const settlements = this.loadCachedList<EmployeeSettlement>("erp_employee_settlements");
    if (settlements) this.settlements = settlements;

    const hornos = this.loadCachedList<HornoCycle>("erp_horno_cycles");
    if (hornos) this.hornoCycles = hornos;

    const patio = this.loadCachedList<PatioDespacho>("erp_patio_despachos");
    if (patio) this.patioDespachos = patio;

    const discounts = this.loadCachedList<CityDiscount>("erp_city_discounts");
    if (discounts) this.cityDiscounts = discounts;
  }

  loadFromSupabaseData(data: {
    employees?: Employee[];
    brickTypes?: BrickType[];
    customers?: Customer[];
    productionBatches?: ProductionBatch[];
    inventoryStock?: InventoryStock[];
    inventoryMovements?: InventoryMovement[];
    orders?: Order[];
    sales?: Sale[];
    payrollPeriods?: PayrollPeriod[];
    payrollDetails?: PayrollDetail[];
    employeeAdvances?: EmployeeAdvance[];
    cashLedger?: CashLedgerEntry[];
    employeeAttendance?: EmployeeAttendance[];
    employeeSettlements?: EmployeeSettlement[];
    hornoCycles?: HornoCycle[];
    patioDespachos?: PatioDespacho[];
    cityDiscounts?: CityDiscount[];
  }) {
    if (Array.isArray(data.employees)) {
      this.employees = data.employees;
      if (typeof window !== "undefined") {
        localStorage.setItem("erp_employees", JSON.stringify(this.employees));
      }
    }
    if (Array.isArray(data.brickTypes)) {
      this.brickTypes = data.brickTypes.map((item) => ({
        ...item,
        image_url: item.image_url || getBrickImageUrl(item),
      }));
      if (typeof window !== "undefined") {
        localStorage.setItem("erp_brick_types", JSON.stringify(this.brickTypes));
      }
    }
    if (Array.isArray(data.customers)) {
      this.customers = data.customers;
      if (typeof window !== "undefined") {
        localStorage.setItem("erp_customers", JSON.stringify(this.customers));
      }
    }
    if (Array.isArray(data.productionBatches)) {
      this.batches = data.productionBatches;
      if (typeof window !== "undefined") {
        localStorage.setItem("erp_production_batches", JSON.stringify(this.batches));
      }
    }
    if (Array.isArray(data.inventoryStock)) {
      this.stock = data.inventoryStock;
      if (typeof window !== "undefined") {
        localStorage.setItem("erp_inventory_stock", JSON.stringify(this.stock));
      }
    }
    if (Array.isArray(data.inventoryMovements)) {
      this.movements = data.inventoryMovements;
      this.saveCachedList("erp_inventory_movements", this.movements);
    }
    if (Array.isArray(data.orders)) {
      this.orders = data.orders;
      this.saveCachedList("erp_orders", this.orders);
    }
    if (Array.isArray(data.sales)) {
      this.sales = data.sales;
      this.saveCachedList("erp_sales", this.sales);
    }
    if (Array.isArray(data.payrollPeriods)) {
      this.payrollPeriods = data.payrollPeriods;
      this.saveCachedList("erp_payroll_periods", this.payrollPeriods);
    }
    if (Array.isArray(data.payrollDetails)) {
      this.payrollDetails = data.payrollDetails;
      this.saveCachedList("erp_payroll_details", this.payrollDetails);
    }
    if (Array.isArray(data.employeeAdvances)) {
      this.advances = data.employeeAdvances;
      this.saveCachedList("erp_employee_advances", this.advances);
    }
    if (Array.isArray(data.cashLedger)) {
      this.cashLedger = data.cashLedger;
      this.saveCachedList("erp_cash_ledger", this.cashLedger);
    }
    if (Array.isArray(data.employeeAttendance)) {
      this.attendances = data.employeeAttendance;
      this.saveCachedList("erp_employee_attendance", this.attendances);
    }
    if (Array.isArray(data.employeeSettlements)) {
      this.settlements = data.employeeSettlements;
      this.saveCachedList("erp_employee_settlements", this.settlements);
    }
    if (Array.isArray(data.hornoCycles)) {
      this.hornoCycles = data.hornoCycles;
      this.saveCachedList("erp_horno_cycles", this.hornoCycles);
    }
    if (Array.isArray(data.patioDespachos)) {
      this.patioDespachos = data.patioDespachos;
      this.saveCachedList("erp_patio_despachos", this.patioDespachos);
    }
    if (Array.isArray(data.cityDiscounts)) {
      this.cityDiscounts = data.cityDiscounts;
      this.saveCachedList("erp_city_discounts", this.cityDiscounts);
    }
  }

  private initEmployees() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_employees");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            this.employees = parsed;
            return;
          }
        }
        this.employees = [];
      } catch (e) {
        console.error("Error reading erp_employees from localStorage", e);
      }
    }
  }

  private saveEmployeesToStorage() {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("erp_employees", JSON.stringify(this.employees));
        window.dispatchEvent(new CustomEvent("erp_employees_updated"));
      } catch (e) {
        console.error("Error writing erp_employees to localStorage", e);
      }
    }
  }

  private initPayrollDetails() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_payroll_details");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            this.payrollDetails = parsed;
            return;
          }
        }
        this.payrollDetails = [];
      } catch (e) {
        console.error("Error reading erp_payroll_details from localStorage", e);
      }
    }
  }

  savePayrollDetailsToStorage() {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("erp_payroll_details", JSON.stringify(this.payrollDetails));
        window.dispatchEvent(new CustomEvent("erp_payroll_updated"));
      } catch (e) {
        console.error("Error writing erp_payroll_details to localStorage", e);
      }
    }
  }

  private initCustomers() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_customers");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            this.customers = parsed;
            return;
          }
        }
        this.customers = [];
      } catch (e) {
        console.error("Error reading erp_customers from localStorage", e);
      }
    }
  }

  private saveCustomersToStorage() {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("erp_customers", JSON.stringify(this.customers));
        window.dispatchEvent(new CustomEvent("erp_customers_updated"));
      } catch (e) {
        console.error("Error writing erp_customers to localStorage", e);
      }
    }
  }

  private initBatches() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_production_batches");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            this.batches = parsed;
            return;
          }
        }
        this.batches = [];
      } catch (e) {
        console.error("Error reading erp_production_batches from localStorage", e);
      }
    }
  }

  private saveBatchesToStorage() {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("erp_production_batches", JSON.stringify(this.batches));
        window.dispatchEvent(new CustomEvent("erp_batches_updated"));
      } catch (e) {
        console.error("Error writing erp_production_batches to localStorage", e);
      }
    }
  }

  private initBrickTypes() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_brick_types");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.brickTypes = parsed.map((item: BrickType) => ({
              ...item,
              image_url: item.image_url || getBrickImageUrl(item),
            }));
            return;
          }
        }
        this.brickTypes = INITIAL_BRICK_TYPES.map((item) => ({
          ...item,
          image_url: item.image_url || getBrickImageUrl(item),
        }));
      } catch (e) {
        console.error("Error reading erp_brick_types from localStorage", e);
      }
    }
  }

  private saveBrickTypesToStorage() {
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("erp_brick_types", JSON.stringify(this.brickTypes));
        window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
      } catch (e) {
        console.error("Error writing erp_brick_types to localStorage", e);
      }
    }
  }

  // Role Management
  getCurrentRole(): UserRole {
    return this.currentUserRole;
  }

  setCurrentRole(role: UserRole) {
    this.currentUserRole = role;
  }

  // EMPLOYEES
  getEmployees(search?: string) {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_employees");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            this.employees = parsed;
          }
        }
      } catch (e) {}
    }
    let list = [...this.employees];
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (e) =>
          e.full_name.toLowerCase().includes(q) ||
          e.document_id.toLowerCase().includes(q) ||
          e.position.toLowerCase().includes(q)
      );
    }
    return list;
  }

  addEmployee(employee: Omit<Employee, "id" | "created_at">): Employee {
    const newEmp: Employee = {
      ...employee,
      id: genUUID(),
      created_at: new Date().toISOString(),
    };
    this.employees.unshift(newEmp);
    this.saveEmployeesToStorage();

    // Sincronización automática inmediata a Supabase
    supabaseSync.pushChange("employees", "insert", newEmp, newEmp.id);

    // Auto-generar detalle de planilla en todos los periodos existentes para que aparezca automáticamente
    const base = newEmp.base_salary || 2750;
    const ant = Number(((base * (newEmp.antiquity_bonus_pct || 0)) / 100).toFixed(2));
    const front = newEmp.frontier_bonus ?? Number((base * 0.20).toFixed(2));
    const prod = 0;
    const totalEarned = Number((base + ant + front + prod).toFixed(2));
    const quincena = Number((totalEarned * 0.50).toFixed(2));
    const netPay = quincena;

    this.payrollPeriods.forEach((period) => {
      const exists = this.payrollDetails.some(
        (pd) => pd.period_id === period.id && pd.employee_id === newEmp.id
      );
      if (!exists) {
        const pdRecord: PayrollDetail = {
          id: genUUID(),
          period_id: period.id,
          employee_id: newEmp.id,
          base_amount: base,
          antiquity_bonus: ant,
          frontier_bonus: front,
          production_bonus: prod,
          total_earned: totalEarned,
          deductions: 0,
          quincena_amount: quincena,
          mid_period_advance: 0,
          personal_advances: 0,
          net_pay: netPay,
          paid: false,
          signed: false,
        };
        this.payrollDetails.push(pdRecord);
        supabaseSync.pushChange("payroll_details", "insert", pdRecord, pdRecord.id);
      }
    });
    this.savePayrollDetailsToStorage();

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "empleados",
      entity_id: newEmp.id,
      description: `Alta de nuevo empleado: ${newEmp.full_name} (${newEmp.position}) - Salario base: Bs ${newEmp.base_salary}`,
      details: { position: newEmp.position, base_salary: newEmp.base_salary, contract_type: newEmp.contract_type },
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_employees_updated"));
    }

    return newEmp;
  }

  updateEmployee(id: string, updates: Partial<Employee>): Employee | null {
    const idx = this.employees.findIndex((e) => e.id === id);
    if (idx === -1) return null;
    this.employees[idx] = { ...this.employees[idx], ...updates };
    this.saveEmployeesToStorage();

    // Sincronización automática inmediata a Supabase
    supabaseSync.pushChange("employees", "update", updates, id);

    if (updates.base_salary !== undefined) {
      this.payrollDetails.forEach((pd) => {
        if (pd.employee_id === id) {
          pd.base_amount = updates.base_salary!;
          pd.total_earned = Number(
            (
              pd.base_amount +
              (pd.antiquity_bonus || 0) +
              (pd.frontier_bonus || 0) +
              (pd.production_bonus || 0) -
              (pd.deductions || 0)
            ).toFixed(2)
          );
          pd.quincena_amount = Number((pd.total_earned * 0.50).toFixed(2));
          pd.net_pay = Math.max(0, Number((pd.quincena_amount - (pd.personal_advances || 0)).toFixed(2)));
          supabaseSync.pushChange("payroll_details", "update", {
            base_amount: pd.base_amount,
            total_earned: pd.total_earned,
            net_pay: pd.net_pay
          }, pd.id);
        }
      });
      this.savePayrollDetailsToStorage();
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "empleados",
      entity_id: id,
      description: `Actualización de empleado: ${this.employees[idx].full_name} (${this.employees[idx].position})`,
      details: updates,
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_employees_updated"));
      window.dispatchEvent(new CustomEvent("erp_payroll_updated"));
    }

    return this.employees[idx];
  }

  deleteEmployee(id: string, skipSync = false): boolean {
    const idx = this.employees.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    const deletedName = this.employees[idx].full_name;
    this.employees.splice(idx, 1);
    this.saveEmployeesToStorage();
    this.payrollDetails = this.payrollDetails.filter((pd) => pd.employee_id !== id);
    this.savePayrollDetailsToStorage();

    // Sincronización automática inmediata a Supabase
    if (!skipSync) {
      supabaseSync.pushChange("employees", "delete", undefined, id);
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "empleados",
      entity_id: id,
      description: `Baja/Eliminación definitiva de empleado: ${deletedName} (ID: ${id})`,
    });

    return true;
  }

  // ATTENDANCE
  getAttendances(date?: string) {
    if (date) {
      return this.attendances.filter(a => a.date === date);
    }
    return [...this.attendances];
  }

  saveAttendance(attendance: Omit<EmployeeAttendance, "id" | "created_at"> & { id?: string }) {
    const existingIndex = this.attendances.findIndex(
      (a) => a.employee_id === attendance.employee_id && a.date === attendance.date
    );
    
    let record: EmployeeAttendance;
    if (existingIndex >= 0) {
      record = {
        ...this.attendances[existingIndex],
        ...attendance,
      };
      this.attendances[existingIndex] = record;
    } else {
      record = {
        ...attendance,
        id: attendance.id || genUUID(),
        created_at: new Date().toISOString()
      };
      this.attendances.push(record);
    }

    // Sincronización automática a Supabase
    supabaseSync.pushChange("employee_attendance", "upsert", record, record.id);

    AuditLogger.log({
      action: existingIndex >= 0 ? "UPDATE" : "CREATE",
      severity: "low",
      module: "empleados",
      description: `Registro de asistencia: Empleado ID ${attendance.employee_id} marcado como "${attendance.status.toUpperCase()}" en fecha ${attendance.date}`,
      details: attendance,
    });
  }

  // SETTLEMENTS
  getSettlements() {
    return [...this.settlements];
  }

  addSettlement(settlement: Omit<EmployeeSettlement, "id" | "created_at">) {
    const newSettlement: EmployeeSettlement = {
      ...settlement,
      id: genUUID(),
      created_at: new Date().toISOString()
    };
    this.settlements.push(newSettlement);
    
    // Deactivate employee
    const empIndex = this.employees.findIndex(e => e.id === settlement.employee_id);
    if (empIndex >= 0) {
      this.employees[empIndex].active = false;
      this.saveEmployeesToStorage();
      supabaseSync.pushChange("employees", "update", { active: false }, settlement.employee_id);
    }

    // Sincronización automática a Supabase
    supabaseSync.pushChange("employee_settlements", "insert", newSettlement, newSettlement.id);

    const emp = this.employees.find(e => e.id === settlement.employee_id);

    // Registrar egreso automáticamente en Libro de Compra y Venta (/caja)
    if (newSettlement.total_amount > 0) {
      this.addCashLedgerEntry({
        movement_date: newSettlement.settlement_date,
        description: `Finiquito MTEPS (${newSettlement.reason.toUpperCase()}) - ${emp?.full_name || "Empleado"}`,
        amount: -Math.abs(Number(newSettlement.total_amount.toFixed(2))),
        category: "planilla",
        account_type: "efectivo",
        reference_type: "employee_settlements",
        reference_id: newSettlement.id,
        beneficiary: emp?.full_name || undefined,
      });
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_employees_updated"));
      window.dispatchEvent(new CustomEvent("erp_cash_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "high",
      module: "nomina",
      entity_id: newSettlement.id,
      description: `Liquidación / Finiquito emitido para: ${emp?.full_name || "Empleado"} - Monto: Bs ${newSettlement.total_amount.toLocaleString()}`,
      details: settlement,
    });

    return newSettlement;
  }

  getEmployeeLast3MonthsPayroll(employeeId: string): { label: string; amount: number }[] {
    const emp = this.employees.find((e) => e.id === employeeId);
    const periodsMap = new Map(this.payrollPeriods.map((p) => [p.id, p]));

    const details = this.payrollDetails
      .filter((pd) => pd.employee_id === employeeId && pd.total_earned > 0)
      .map((pd) => {
        const period = periodsMap.get(pd.period_id);
        return {
          startDate: period?.start_date || "",
          label: period ? `${period.start_date} al ${period.end_date}` : "Planilla",
          amount: Number(pd.total_earned || 0),
        };
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .slice(0, 3);

    const fallbackMonthly = emp
      ? Number(
          (
            (emp.base_salary || 0) +
            ((emp.base_salary || 0) * (emp.antiquity_bonus_pct || 0)) / 100 +
            (emp.frontier_bonus || 0)
          ).toFixed(2)
        )
      : 0;

    const result: { label: string; amount: number }[] = [];
    for (let i = 0; i < 3; i++) {
      if (details[i]) {
        result.push({ label: details[i].label, amount: details[i].amount });
      } else {
        result.push({ label: `Mes ${i + 1} (Base estimada)`, amount: fallbackMonthly });
      }
    }
    return result;
  }

  getEmployeePendingAdvances(employeeId: string): { total: number; count: number } {
    const unpaidPayrollAdv = this.payrollDetails
      .filter((pd) => pd.employee_id === employeeId && !pd.paid && (pd.personal_advances || 0) > 0)
      .reduce((sum, pd) => sum + Number(pd.personal_advances || 0), 0);

    const rawAdvances = this.advances.filter((a) => a.employee_id === employeeId);
    const rawAdvancesTotal = rawAdvances.reduce((sum, a) => sum + Number(a.amount || 0), 0);

    // Evitar doble conteo: usar el mayor entre anticipos pendientes en planilla abierta o registros directos si no hay planilla
    const total = unpaidPayrollAdv > 0 ? unpaidPayrollAdv : rawAdvancesTotal;
    return {
      total: Number(total.toFixed(2)),
      count: rawAdvances.length,
    };
  }

  // BRICK TYPES
  getBrickTypes() {
    if (typeof window !== "undefined") {
      try {
        const saved = localStorage.getItem("erp_brick_types");
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.brickTypes = parsed.map((item: BrickType) => {
              const init = INITIAL_BRICK_TYPES.find(
                (ib) => ib.id === item.id || ib.name.toLowerCase().trim() === item.name?.toLowerCase().trim()
              );
              return {
                ...init,
                ...item,
                image_url: item.image_url || getBrickImageUrl(item) || init?.image_url,
              };
            });
          }
        }
      } catch (e) {}
    }
    return this.brickTypes.map((item) => ({
      ...item,
      image_url: item.image_url || getBrickImageUrl(item),
    }));
  }

  addBrickType(bt: Omit<BrickType, "id">): BrickType {
    const newBt: BrickType = {
      ...bt,
      id: genUUID(),
    };
    this.brickTypes.push(newBt);
    this.saveBrickTypesToStorage();

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
    }

    // 1. Insertar primero en brick_types y esperar el id confirmado antes de inicializar inventory_stock
    void (async () => {
      const btRes = await supabaseSync.pushChangeDetailed("brick_types", "insert", newBt, newBt.id);
      if (!btRes.success) {
        // Revertir en memoria si falló la inserción en productos para evitar registros huérfanos
        this.brickTypes = this.brickTypes.filter((item) => item.id !== newBt.id);
        this.saveBrickTypesToStorage();
        if (typeof window !== "undefined") {
          window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
        }
        return;
      }

      const confirmedId = (btRes.record as { id?: string } | undefined)?.id || newBt.id;
      if (confirmedId !== newBt.id) {
        newBt.id = confirmedId;
        this.saveBrickTypesToStorage();
      }

      // 2. Solo después de confirmar que el producto existe en BD, inicializar stock en 0
      const locations: InventoryLocation[] = ["patio_secado", "horno", "bodega_terminado"];
      for (const loc of locations) {
        const stockRow: InventoryStock = {
          id: genUUID(),
          brick_type_id: confirmedId,
          location: loc,
          quantity: 0,
        };
        this.stock.push(stockRow);
        await supabaseSync.pushChangeDetailed("inventory_stock", "insert", stockRow, stockRow.id);
      }
      this.saveCachedList("erp_inventory_stock", this.stock);

      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
        window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
        window.dispatchEvent(new CustomEvent("erp_sync_completed"));
      }
    })();

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "inventario",
      entity_id: newBt.id,
      description: `Nuevo tipo de producto registrado: ${newBt.name} (Precio base: Bs ${newBt.sale_price})`,
      details: newBt,
    });

    return newBt;
  }

  updateBrickType(id: string, updates: Partial<Omit<BrickType, "id">>): BrickType | null {
    const idx = this.brickTypes.findIndex(bt => bt.id === id);
    if (idx === -1) return null;
    this.brickTypes[idx] = {
      ...this.brickTypes[idx],
      ...updates
    };
    this.saveBrickTypesToStorage();

    // Sincronización automática a Supabase
    supabaseSync.pushChange("brick_types", "update", updates, id);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "inventario",
      entity_id: id,
      description: `Actualización de producto: ${this.brickTypes[idx].name}`,
      details: updates,
    });

    return this.brickTypes[idx];
  }

  deleteBrickType(id: string, skipSync = false): boolean {
    const idx = this.brickTypes.findIndex((bt) => bt.id === id);
    if (idx === -1) return false;
    const deletedName = this.brickTypes[idx].name;
    this.brickTypes.splice(idx, 1);
    this.saveBrickTypesToStorage();
    this.stock = this.stock.filter((s) => s.brick_type_id !== id);
    this.saveCachedList("erp_inventory_stock", this.stock);

    if (!skipSync) {
      supabaseSync.pushChange("brick_types", "delete", undefined, id);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "inventario",
      entity_id: id,
      description: `Eliminación de producto del catálogo: ${deletedName}`,
      details: { id, name: deletedName },
    });

    return true;
  }

  getNextFolioNumber(): string {
    const numbers = this.batches
      .map((b) => b.folio_number)
      .filter((f): f is string => Boolean(f))
      .map((f) => {
        const m = f.match(/\d+/);
        return m ? parseInt(m[0], 10) : 0;
      });

    const maxNum = numbers.length > 0 ? Math.max(...numbers) : 100;
    const next = maxNum + 1;
    return `FOL-${String(next).padStart(5, "0")}`;
  }

  // PRODUCTION BATCHES (VACIADOS)
  getProductionBatches(filter?: { date?: string; operatorId?: string; brickTypeId?: string }) {
    let list = this.batches.map((b, idx) => ({
      ...b,
      folio_number: b.folio_number || `FOL-${String(101 + idx).padStart(5, "0")}`,
      brick_type: this.brickTypes.find((bt) => bt.id === b.brick_type_id),
      operator: this.employees.find((e) => e.id === b.operator_id),
    }));

    if (filter?.date) {
      list = list.filter((b) => b.production_date === filter.date);
    }
    if (filter?.operatorId) {
      list = list.filter((b) => b.operator_id === filter.operatorId);
    }
    if (filter?.brickTypeId) {
      list = list.filter((b) => b.brick_type_id === filter.brickTypeId);
    }

    return list.sort((a, b) => b.production_date.localeCompare(a.production_date));
  }

  upsertProductionBatch(
    batchData: Omit<ProductionBatch, "id" | "created_at"> & { id?: string }
  ): ProductionBatch {
    const finalFolio =
      batchData.folio_number && batchData.folio_number.trim() !== ""
        ? batchData.folio_number
        : this.getNextFolioNumber();

    // Si ya existe batch por (production_date, brick_type_id, operator_id, shift)
    const existingIdx = this.batches.findIndex(
      (b) =>
        b.production_date === batchData.production_date &&
        b.brick_type_id === batchData.brick_type_id &&
        b.operator_id === batchData.operator_id &&
        b.shift === batchData.shift
    );

    let batch: ProductionBatch;

    if (existingIdx >= 0) {
      batch = { ...this.batches[existingIdx], ...batchData, folio_number: finalFolio };
      this.batches[existingIdx] = batch;
    } else {
      batch = {
        ...batchData,
        folio_number: finalFolio,
        id: batchData.id || genUUID(),
        created_at: new Date().toISOString(),
      };
      this.batches.unshift(batch);
    }

    // Auto actualización de stock si pasa a 'terminado' o 'secando'
    if (batch.status === "secando" || batch.status === "verde") {
      this.adjustStock(batch.brick_type_id, "patio_secado", batch.quantity_produced);
    } else if (batch.status === "terminado") {
      this.adjustStock(batch.brick_type_id, "bodega_terminado", batch.quantity_produced);
    }

    this.saveBatchesToStorage();

    // Sincronización automática a Supabase
    supabaseSync.pushChange("production_batches", "upsert", {
      id: batch.id,
      production_date: batch.production_date,
      brick_type_id: batch.brick_type_id,
      operator_id: batch.operator_id,
      shift: batch.shift,
      quantity_produced: batch.quantity_produced,
      status: batch.status,
      supervisor_id: batch.supervisor_id,
      notes: batch.notes || `Folio: ${batch.folio_number} | Horno: ${batch.horno || "Horno 1"}`
    }, batch.id);

    const btName = this.brickTypes.find((bt) => bt.id === batch.brick_type_id)?.name || "Ladrillo";
    AuditLogger.log({
      action: existingIdx >= 0 ? "UPDATE" : "CREATE",
      severity: "medium",
      module: "produccion",
      entity_id: batch.id,
      description: `Vaciado de producción ${existingIdx >= 0 ? "actualizado" : "registrado"}: ${batch.quantity_produced.toLocaleString()} unid. de ${btName} en ${batch.horno || "Horno 1"} (${batch.shift})`,
      details: { folio: batch.folio_number, horno: batch.horno, quantity: batch.quantity_produced, shift: batch.shift },
    });

    return batch;
  }

  deleteProductionBatch(id: string, skipSync = false): boolean {
    const idx = this.batches.findIndex((b) => b.id === id);
    if (idx === -1) return false;
    const b = this.batches[idx];
    const btName = this.brickTypes.find((bt) => bt.id === b.brick_type_id)?.name || "Ladrillo";
    this.batches.splice(idx, 1);
    this.saveBatchesToStorage();

    // Sincronización automática a Supabase
    if (!skipSync) {
      supabaseSync.pushChange("production_batches", "delete", undefined, id);
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "produccion",
      entity_id: id,
      description: `Eliminación de vaciado de producción: ${b.quantity_produced?.toLocaleString()} unid. de ${btName} en ${b.horno || "Horno 1"} (${b.production_date})`,
      details: { folio: b.folio_number, quantity: b.quantity_produced, date: b.production_date },
    });

    return true;
  }

  // INVENTORY
  private syncHornoStockWithCycles() {
    const activeStatuses: HornoStatus[] = ["cargando", "en_quema", "enfriando", "deshorne"];
    const expectedByBrick = new Map<string, number>();

    this.hornoCycles.forEach((c) => {
      if (!activeStatuses.includes(c.status)) return;
      if (c.items && c.items.length > 0) {
        c.items.forEach((it) => {
          expectedByBrick.set(
            it.brick_type_id,
            (expectedByBrick.get(it.brick_type_id) || 0) + (it.cantidad_ingreso || 0)
          );
        });
      } else if (c.brick_type_id) {
        expectedByBrick.set(
          c.brick_type_id,
          (expectedByBrick.get(c.brick_type_id) || 0) + (c.cantidad_ingreso || 0)
        );
      }
    });

    // Actualizar o eliminar registros existentes de 'horno' para cuadrar 1:1 con ciclos activos
    this.stock = this.stock.filter((s) => {
      if (s.location !== "horno") return true;
      return expectedByBrick.has(s.brick_type_id);
    });

    expectedByBrick.forEach((qty, brickTypeId) => {
      const existing = this.stock.find(
        (s) => s.brick_type_id === brickTypeId && s.location === "horno"
      );
      if (existing) {
        existing.quantity = qty;
      } else if (qty > 0) {
        this.stock.push({
          id: genUUID(),
          brick_type_id: brickTypeId,
          location: "horno",
          quantity: qty,
        });
      }
    });
  }

  getInventoryStock() {
    this.syncHornoStockWithCycles();
    return this.stock.map((s) => ({
      ...s,
      brick_type: this.brickTypes.find((bt) => bt.id === s.brick_type_id),
    }));
  }

  private adjustStock(brickTypeId: string, location: InventoryLocation, delta: number) {
    const item = this.stock.find(
      (s) => s.brick_type_id === brickTypeId && s.location === location
    );
    if (item) {
      item.quantity = Math.max(0, item.quantity + delta);
    } else {
      this.stock.push({
        id: genUUID(),
        brick_type_id: brickTypeId,
        location,
        quantity: Math.max(0, delta),
      });
    }
  }

  addInventoryMovement(
    m: Omit<InventoryMovement, "id" | "created_at"> & { created_at?: string }
  ): InventoryMovement {
    const movement: InventoryMovement = {
      ...m,
      id: genUUID(),
      created_at: m.created_at || new Date().toISOString(),
    };
    this.movements.unshift(movement);

    if (m.movement_type === "entrada" && m.to_location) {
      this.adjustStock(m.brick_type_id, m.to_location, m.quantity);
    } else if (m.movement_type === "salida" && m.from_location) {
      this.adjustStock(m.brick_type_id, m.from_location, -m.quantity);
    } else if (m.movement_type === "traslado" && m.from_location && m.to_location) {
      this.adjustStock(m.brick_type_id, m.from_location, -m.quantity);
      this.adjustStock(m.brick_type_id, m.to_location, m.quantity);
    }

    // Sincronización automática a Supabase
    supabaseSync.pushChange("inventory_movements", "insert", movement, movement.id);

    const btName = this.brickTypes.find((bt) => bt.id === m.brick_type_id)?.name || "Ladrillo";
    AuditLogger.log({
      action: "STOCK_ADJUSTMENT",
      severity: "medium",
      module: "inventario",
      entity_id: movement.id,
      description: `Movimiento de inventario [${m.movement_type.toUpperCase()}]: ${m.quantity.toLocaleString()} unid. de ${btName} (${m.from_location || "Origen"} -> ${m.to_location || "Destino"})`,
      details: m,
    });

    return movement;
  }

  getInventoryMovements() {
    return this.movements.map((m) => ({
      ...m,
      brick_type: this.brickTypes.find((bt) => bt.id === m.brick_type_id),
    }));
  }

  // SALES & ORDERS
  getCustomers() {
    return [...this.customers];
  }

  addCustomer(
    c: Omit<Customer, "id" | "created_at"> & { id?: string; created_at?: string },
    skipSync = false
  ): Customer {
    const newCust: Customer = {
      ...c,
      id: c.id || genUUID(),
      created_at: c.created_at || new Date().toISOString(),
    };
    this.customers.push(newCust);
    this.saveCustomersToStorage();

    // Sincronización automática a Supabase
    if (!skipSync) {
      supabaseSync.pushChange("customers", "insert", newCust, newCust.id);
    }

    AuditLogger.log({
      action: "CREATE",
      severity: "low",
      module: "ventas",
      entity_id: newCust.id,
      description: `Registro de nuevo cliente: ${newCust.name} (NIT/CI: ${newCust.tax_id || "S/N"}) - Tel: ${newCust.phone || "S/N"}`,
      details: { ...newCust },
    });

    return newCust;
  }

  updateCustomer(id: string, updates: Partial<Customer>, skipSync = false): Customer | null {
    const idx = this.customers.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    this.customers[idx] = { ...this.customers[idx], ...updates };
    this.saveCustomersToStorage();

    // Sincronización automática a Supabase
    if (!skipSync) {
      supabaseSync.pushChange("customers", "update", updates, id);
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "low",
      module: "ventas",
      entity_id: id,
      description: `Actualización de datos del cliente: ${this.customers[idx].name}`,
      details: updates,
    });

    return this.customers[idx];
  }

  deleteCustomer(id: string, skipSync = false): boolean {
    const idx = this.customers.findIndex((c) => c.id === id);
    if (idx === -1) return false;
    const cName = this.customers[idx].name;
    this.customers.splice(idx, 1);
    this.saveCustomersToStorage();

    // Sincronización automática a Supabase
    if (!skipSync) {
      supabaseSync.pushChange("customers", "delete", undefined, id);
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "ventas",
      entity_id: id,
      description: `Eliminación de cliente: ${cName} (ID: ${id})`,
    });

    return true;
  }

  // CITY DISCOUNTS (DESCUENTOS POR CIUDAD)
  getCityDiscounts(): CityDiscount[] {
    return [...this.cityDiscounts];
  }

  getDiscountForCity(city?: string): number {
    if (!city) return 0;
    const clean = city.trim().toLowerCase();
    const found = this.cityDiscounts.find(
      (cd) => cd.city.toLowerCase() === clean && cd.active
    );
    return found ? found.discount_percentage : 0;
  }

  saveCityDiscount(city: string, discount_percentage: number, description?: string): CityDiscount {
    const cleanCity = city.trim();
    const existingIdx = this.cityDiscounts.findIndex(
      (cd) => cd.city.toLowerCase() === cleanCity.toLowerCase()
    );
    let result: CityDiscount;
    if (existingIdx >= 0) {
      this.cityDiscounts[existingIdx] = {
        ...this.cityDiscounts[existingIdx],
        discount_percentage,
        description: description ?? this.cityDiscounts[existingIdx].description,
        active: true,
      };
      result = this.cityDiscounts[existingIdx];
      this.saveCachedList("erp_city_discounts", this.cityDiscounts);
      supabaseSync.pushChange(
        "city_discounts",
        "update",
        {
          discount_percentage,
          description: result.description,
          active: true,
        },
        result.id
      );
    } else {
      const newCd: CityDiscount = {
        id: genUUID(),
        city: cleanCity,
        discount_percentage,
        description: description || `Descuento especial ${cleanCity}`,
        active: true,
      };
      this.cityDiscounts.push(newCd);
      result = newCd;
      this.saveCachedList("erp_city_discounts", this.cityDiscounts);
      supabaseSync.pushChange("city_discounts", "insert", newCd, newCd.id);
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "ventas",
      description: `Descuento regional configurado para ${cleanCity}: ${discount_percentage}%`,
      details: { city: cleanCity, discount_percentage, description },
    });

    return result;
  }

  deleteCityDiscount(id: string, skipSync = false): void {
    this.cityDiscounts = this.cityDiscounts.filter((cd) => cd.id !== id);
    this.saveCachedList("erp_city_discounts", this.cityDiscounts);
    if (!skipSync) {
      supabaseSync.pushChange("city_discounts", "delete", undefined, id);
    }
    AuditLogger.log({
      action: "DELETE",
      severity: "medium",
      module: "ventas",
      entity_id: id,
      description: `Eliminación de regla de descuento regional (ID: ${id})`,
    });
  }

  getOrders() {
    return this.orders.map((o) => {
      const cust = this.customers.find((c) => c.id === o.customer_id);
      const city = o.city || cust?.city || "Santa Cruz";
      const cityDiscountPct = o.city_discount_pct !== undefined ? o.city_discount_pct : this.getDiscountForCity(city);
      const subtotal = o.subtotal !== undefined
        ? o.subtotal
        : (o.items || []).reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
      const cityDiscountAmount = o.city_discount_amount !== undefined
        ? o.city_discount_amount
        : Number(((subtotal * cityDiscountPct) / 100).toFixed(2));
      const totalAmount = o.total_amount !== undefined
        ? o.total_amount
        : Math.max(0, subtotal - cityDiscountAmount);

      const stockList = this.getInventoryStock();
      const orderType = o.order_type || "stock";
      let operationalStatus =
        o.operational_status ||
        (o.status === "cancelado" || o.delivery_status === "cancelado"
          ? "cancelado"
          : o.status === "vendido" || o.delivery_status === "entregado"
          ? "entregado"
          : orderType === "contra_produccion"
          ? "por_producir"
          : "listo_en_bodega");

      // Corrección automática para pedidos pendientes cuyo producto no tiene stock físico suficiente en bodega (ej. stock 0)
      if (
        o.status === "pendiente" &&
        o.delivery_status !== "entregado" &&
        o.delivery_status !== "cancelado" &&
        operationalStatus === "listo_en_bodega"
      ) {
        const lacksPhysicalStock = (o.items || []).some((item) => {
          const physical = stockList
            .filter((s) => s.brick_type_id === item.brick_type_id && s.location === "bodega_terminado")
            .reduce((sum, s) => sum + (s.quantity || 0), 0);
          return physical < (item.quantity || 0);
        });
        if (lacksPhysicalStock) {
          operationalStatus = "por_producir";
        }
      }

      return {
        ...o,
        order_type: orderType,
        operational_status: operationalStatus,
        ready_at: o.ready_at || (operationalStatus === "listo_en_bodega" ? o.created_at : undefined),
        city,
        city_discount_pct: cityDiscountPct,
        city_discount_amount: cityDiscountAmount,
        subtotal,
        total_amount: totalAmount,
        customer: cust,
        driver: this.employees.find((e) => e.id === o.driver_id),
        items: (o.items || []).map((item) => ({
          ...item,
          brick_type: this.brickTypes.find((bt) => bt.id === item.brick_type_id),
        })),
      };
    }).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  createOrder(orderData: Omit<Order, "id" | "created_at">): Order {
    const cust = this.customers.find((c) => c.id === orderData.customer_id);
    const city = orderData.city || cust?.city || "Santa Cruz";
    const cityDiscountPct = orderData.city_discount_pct !== undefined ? orderData.city_discount_pct : this.getDiscountForCity(city);
    const subtotal = orderData.subtotal !== undefined
      ? orderData.subtotal
      : (orderData.items || []).reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
    const discountAmount = orderData.city_discount_amount !== undefined
      ? orderData.city_discount_amount
      : Number(((subtotal * cityDiscountPct) / 100).toFixed(2));
    const totalAmount = orderData.total_amount !== undefined
      ? orderData.total_amount
      : Math.max(0, subtotal - discountAmount);

    const orderType = orderData.order_type || "stock";
    const isAlreadyDelivered = orderData.status === "vendido" || orderData.delivery_status === "entregado";
    const operationalStatus =
      orderData.operational_status ||
      (isAlreadyDelivered
        ? "entregado"
        : orderType === "contra_produccion"
        ? "por_producir"
        : "listo_en_bodega");

    const nowIso = new Date().toISOString();
    const newOrder: Order = {
      ...orderData,
      order_type: orderType,
      operational_status: operationalStatus,
      ready_at: orderData.ready_at || (operationalStatus === "listo_en_bodega" ? nowIso : undefined),
      delivered_at: orderData.delivered_at || (isAlreadyDelivered ? nowIso : undefined),
      city,
      city_discount_pct: cityDiscountPct,
      city_discount_amount: discountAmount,
      subtotal,
      total_amount: totalAmount,
      delivery_status: orderData.delivery_status || "programado",
      id: genUUID(),
      created_at: nowIso,
    };
    this.orders.unshift(newOrder);

    // Sincronización automática a Supabase
    supabaseSync.pushChange("orders", "insert", newOrder, newOrder.id);

    // Si el pedido ya nace entregado/vendido, descontar de bodega una sola vez; si es pendiente, queda solo como reserva lógica.
    if (newOrder.status === "vendido" || newOrder.delivery_status === "entregado") {
      (newOrder.items || []).forEach((item) => {
        this.addInventoryMovement({
          brick_type_id: item.brick_type_id,
          movement_type: "salida",
          quantity: item.quantity,
          from_location: "bodega_terminado",
          reference_id: newOrder.id,
          reference_type: "order_delivery",
        });
      });
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "ventas",
      entity_id: newOrder.id,
      description: `Nuevo pedido #${newOrder.id.slice(-6)} registrado para ${cust?.name || "Cliente"} - Total: Bs ${totalAmount.toLocaleString()} (${newOrder.city})`,
      details: { items_count: newOrder.items?.length, total_amount: totalAmount, city },
    });

    return newOrder;
  }

  private deductOrderStockOnce(order: Order) {
    const alreadyDeducted = this.movements.some(
      (m) =>
        m.reference_id === order.id &&
        (m.reference_type === "order_delivery" || m.reference_type === "order")
    );
    if (alreadyDeducted) return;

    (order.items || []).forEach((item) => {
      this.addInventoryMovement({
        brick_type_id: item.brick_type_id,
        movement_type: "salida",
        quantity: item.quantity,
        from_location: "bodega_terminado",
        reference_id: order.id,
        reference_type: "order_delivery",
      });
    });
  }

  private getFreeBodegaStockForBrick(brickTypeId: string): number {
    const physical = this.getInventoryStock().find(
      (s) => s.brick_type_id === brickTypeId && s.location === "bodega_terminado"
    )?.quantity || 0;
    const reserved = this.orders
      .filter(
        (o) =>
          o.status === "pendiente" &&
          (o.operational_status || (o.order_type === "contra_produccion" ? "por_producir" : "listo_en_bodega")) ===
            "listo_en_bodega"
      )
      .reduce((sum, o) => {
        const qty = (o.items || [])
          .filter((it) => it.brick_type_id === brickTypeId)
          .reduce((s, it) => s + it.quantity, 0);
        return sum + qty;
      }, 0);
    return Math.max(0, physical - reserved);
  }

  reconcileProductionOrders(): number {
    const pendingProduction = this.orders
      .filter(
        (o) =>
          o.status === "pendiente" &&
          (o.operational_status || (o.order_type === "contra_produccion" ? "por_producir" : "listo_en_bodega")) ===
            "por_producir"
      )
      .sort((a, b) => a.created_at.localeCompare(b.created_at));

    let promotedCount = 0;
    for (const order of pendingProduction) {
      const items = order.items || [];
      if (items.length === 0) continue;
      const canFulfill = items.every(
        (item) => this.getFreeBodegaStockForBrick(item.brick_type_id) >= item.quantity
      );
      if (canFulfill) {
        order.operational_status = "listo_en_bodega";
        order.ready_at = order.ready_at || new Date().toISOString();
        supabaseSync.pushChange("orders", "update", {
          operational_status: "listo_en_bodega",
          ready_at: order.ready_at,
        }, order.id);
        promotedCount++;
        AuditLogger.log({
          action: "UPDATE",
          severity: "medium",
          module: "ventas",
          entity_id: order.id,
          description: `Pedido contra producción #${order.id.slice(-6)} cubierto por Deshorne y habilitado como LISTO EN BODEGA`,
        });
      }
    }

    if (promotedCount > 0 && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }
    return promotedCount;
  }

  promoteOrderToReady(orderId: string): { ok: boolean; message?: string } {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, message: "Pedido no encontrado" };
    if (order.status !== "pendiente") return { ok: false, message: "El pedido ya no está pendiente" };
    const items = order.items || [];
    for (const item of items) {
      const free = this.getFreeBodegaStockForBrick(item.brick_type_id);
      if (item.quantity > free) {
        const brickName = this.brickTypes.find((b) => b.id === item.brick_type_id)?.name || "Producto";
        return {
          ok: false,
          message: `Stock libre insuficiente en Bodega para ${brickName} (libre: ${free.toLocaleString()}, requerido: ${item.quantity.toLocaleString()}).`,
        };
      }
    }
    order.operational_status = "listo_en_bodega";
    order.ready_at = order.ready_at || new Date().toISOString();
    supabaseSync.pushChange("orders", "update", {
      operational_status: "listo_en_bodega",
      ready_at: order.ready_at,
    }, order.id);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }
    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "ventas",
      entity_id: order.id,
      description: `Pedido #${order.id.slice(-6)} pasado manualmente a LISTO EN BODEGA`,
    });
    return { ok: true };
  }

  updateOrderDeliveryStatus(orderId: string, deliveryStatus: DeliveryStatus): Order | null {
    const order = this.orders.find(o => o.id === orderId);
    if (!order) return null;
    const prevStatus = order.delivery_status;

    if (deliveryStatus === "entregado") {
      order.delivery_status = "entregado";
      order.status = "vendido";
      order.operational_status = "entregado";
      order.delivered_at = order.delivered_at || new Date().toISOString();
      this.deductOrderStockOnce(order);
      this.convertOrderToSale(order.id, "efectivo");
    } else if (deliveryStatus === "cancelado") {
      this.cancelOrder(order.id);
    } else {
      order.delivery_status = deliveryStatus;
      if (order.status === "vendido") {
        order.status = "pendiente";
        order.operational_status = order.order_type === "contra_produccion" ? "por_producir" : "listo_en_bodega";
      }
    }

    // Sincronización automática a Supabase
    supabaseSync.pushChange("orders", "update", {
      status: order.status,
      delivery_status: order.delivery_status,
      operational_status: order.operational_status,
      delivered_at: order.delivered_at,
    }, orderId);

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "ventas",
      entity_id: orderId,
      description: `Estado de entrega de pedido #${order.id.slice(-6)} actualizado a "${deliveryStatus.toUpperCase()}"`,
      details: { delivery_status: deliveryStatus, previous_status: prevStatus },
    });

    return order;
  }

  updateOrderDriver(orderId: string, driverId: string): Order | null {
    const order = this.orders.find(o => o.id === orderId);
    if (!order) return null;
    order.driver_id = driverId || undefined;
    const driver = this.employees.find((e) => e.id === driverId);

    supabaseSync.pushChange("orders", "update", { driver_id: order.driver_id || null }, orderId);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "low",
      module: "ventas",
      entity_id: orderId,
      description: `Chofer asignado al pedido #${order.id.slice(-6)}: ${driver?.full_name || driverId || "Sin asignar"}`,
      details: { driver_id: driverId },
    });

    return order;
  }

  markOrderNotified(orderId: string): Order | null {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return null;
    const nowIso = new Date().toISOString();
    order.notified_at = nowIso;

    supabaseSync.pushChange("orders", "update", { notified_at: nowIso }, orderId);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "low",
      module: "ventas",
      entity_id: orderId,
      description: `Cliente avisado para retiro de pedido #${order.id.slice(-6)}`,
      details: { notified_at: nowIso },
    });

    return order;
  }

  updateOrderDispatchPlan(
    orderId: string,
    plan: { driverId?: string; deliveryDate?: string; vehiclePlate?: string }
  ): Order | null {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return null;

    if (plan.driverId !== undefined) order.driver_id = plan.driverId || undefined;
    if (plan.deliveryDate !== undefined) order.delivery_date = plan.deliveryDate || undefined;
    if (plan.vehiclePlate !== undefined) order.vehicle_plate = plan.vehiclePlate || undefined;

    supabaseSync.pushChange(
      "orders",
      "update",
      {
        driver_id: order.driver_id || null,
        delivery_date: order.delivery_date || null,
        vehicle_plate: order.vehicle_plate || null,
      },
      orderId
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "low",
      module: "ventas",
      entity_id: orderId,
      description: `Planificación de despacho actualizada para pedido #${order.id.slice(-6)}`,
      details: plan,
    });

    return order;
  }

  confirmOrderDelivery(
    orderId: string,
    details: {
      driverId?: string;
      driverName?: string;
      pickupPerson?: string;
      vehiclePlate?: string;
      exportDocNumber?: string;
      notes?: string;
    }
  ): Order | null {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return null;

    const nowIso = new Date().toISOString();
    if (details.driverId !== undefined) order.driver_id = details.driverId || undefined;
    if (details.driverName !== undefined) order.driver_name = details.driverName || undefined;
    if (details.pickupPerson !== undefined) order.pickup_person = details.pickupPerson || undefined;
    if (details.vehiclePlate !== undefined) order.vehicle_plate = details.vehiclePlate || undefined;
    if (details.exportDocNumber !== undefined) order.export_doc_number = details.exportDocNumber || undefined;
    if (details.notes) {
      order.notes = order.notes ? `${order.notes} | Retiro: ${details.notes}` : `Retiro: ${details.notes}`;
    }

    order.delivery_status = "entregado";
    order.status = "vendido";
    order.operational_status = "entregado";
    order.delivered_at = nowIso;

    this.deductOrderStockOnce(order);
    this.convertOrderToSale(order.id, "efectivo");

    supabaseSync.pushChange(
      "orders",
      "update",
      {
        status: order.status,
        delivery_status: order.delivery_status,
        operational_status: order.operational_status,
        delivered_at: order.delivered_at,
        driver_id: order.driver_id || null,
        driver_name: order.driver_name || null,
        pickup_person: order.pickup_person || null,
        vehicle_plate: order.vehicle_plate || null,
        export_doc_number: order.export_doc_number || null,
        notes: order.notes || null,
      },
      orderId
    );

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "ventas",
      entity_id: orderId,
      description: `Salida física confirmada para pedido #${order.id.slice(-6)} (${details.pickupPerson || details.driverName || "Chofer asignado"})`,
      details: { ...details, delivered_at: nowIso },
    });

    return order;
  }

  updateOrderLogistics(
    orderId: string,
    payload: {
      deliveryStatus?: DeliveryStatus;
      driverId?: string;
      driverName?: string;
      vehiclePlate?: string;
      exportDocNumber?: string;
      notes?: string;
    }
  ): Order | null {
    const order = this.orders.find((o) => o.id === orderId);
    if (!order) return null;

    if (payload.driverId !== undefined) order.driver_id = payload.driverId || undefined;
    if (payload.driverName !== undefined) order.driver_name = payload.driverName || undefined;
    if (payload.vehiclePlate !== undefined) order.vehicle_plate = payload.vehiclePlate || undefined;
    if (payload.exportDocNumber !== undefined) order.export_doc_number = payload.exportDocNumber || undefined;
    if (payload.notes) {
      order.notes = order.notes ? `${order.notes} | Logística: ${payload.notes}` : `Logística: ${payload.notes}`;
    }

    if (payload.deliveryStatus === "entregado") {
      return this.confirmOrderDelivery(orderId, {
        driverId: order.driver_id,
        driverName: order.driver_name,
        pickupPerson:
          order.driver_name ||
          this.employees.find((e) => e.id === order.driver_id)?.full_name ||
          order.pickup_person ||
          "Despacho confirmado",
        vehiclePlate: order.vehicle_plate,
        exportDocNumber: order.export_doc_number,
      });
    }

    if (payload.deliveryStatus) {
      order.delivery_status = payload.deliveryStatus;
    }

    supabaseSync.pushChange(
      "orders",
      "update",
      {
        delivery_status: order.delivery_status || "programado",
        driver_id: order.driver_id || null,
        driver_name: order.driver_name || null,
        vehicle_plate: order.vehicle_plate || null,
        export_doc_number: order.export_doc_number || null,
        notes: order.notes || null,
      },
      orderId
    );

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "low",
      module: "ventas",
      entity_id: orderId,
      description: `Logística actualizada para pedido #${order.id.slice(-6)} (${order.delivery_status || "programado"})`,
      details: payload,
    });

    return order;
  }

  getSales() {
    return this.sales.map((s) => ({
      ...s,
      customer: this.customers.find((c) => c.id === s.customer_id),
      items: (s.items || []).map((item) => ({
        ...item,
        brick_type: this.brickTypes.find((bt) => bt.id === item.brick_type_id),
      })),
    }));
  }

  createSale(saleData: Omit<Sale, "id" | "created_at">): Sale {
    const newSale: Sale = {
      ...saleData,
      id: genUUID(),
      created_at: new Date().toISOString(),
    };
    this.sales.unshift(newSale);

    // Sincronización automática a Supabase
    supabaseSync.pushChange("sales", "insert", newSale, newSale.id);

    // Descontar inventario automáticamente de bodega_terminado por cada ítem
    (newSale.items || []).forEach((item) => {
      this.addInventoryMovement({
        brick_type_id: item.brick_type_id,
        movement_type: "salida",
        quantity: item.quantity,
        from_location: "bodega_terminado",
        reference_id: newSale.id,
        reference_type: "sale",
      });
    });

    // Registrar automático en Caja General
    this.addCashLedgerEntry({
      movement_date: getTodayDateString(),
      description: `Venta #${newSale.id.slice(-6)} - ${newSale.payment_method.toUpperCase()}`,
      amount: newSale.total_amount,
      category: "venta",
      reference_type: "sale",
      reference_id: newSale.id,
    });

    const cust = this.customers.find((c) => c.id === newSale.customer_id);
    AuditLogger.log({
      action: "CREATE",
      severity: "high",
      module: "ventas",
      entity_id: newSale.id,
      description: `Venta directa #${newSale.id.slice(-6)} registrada por Bs ${newSale.total_amount.toLocaleString()} a ${cust?.name || "Cliente"} (Método: ${newSale.payment_method.toUpperCase()})`,
      details: { total_amount: newSale.total_amount, payment_method: newSale.payment_method },
    });

    return newSale;
  }

  convertOrderToSale(orderId: string, paymentMethod: "efectivo" | "transferencia" | "credito" = "efectivo"): Sale | null {
    const orderIndex = this.orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) return null;
    
    const order = this.orders[orderIndex];
    const existingSale = this.sales.find((s) => s.order_id === orderId);
    if (existingSale) {
      order.status = "vendido";
      order.delivery_status = "entregado";
      order.operational_status = "entregado";
      this.deductOrderStockOnce(order);
      return existingSale;
    }

    order.status = "vendido";
    order.delivery_status = "entregado";
    order.operational_status = "entregado";
    this.deductOrderStockOnce(order);

    const totalAmount =
      order.total_amount !== undefined
        ? order.total_amount
        : (order.items || []).reduce((acc, item) => acc + item.quantity * item.unit_price, 0);

    const newSale: Sale = {
      id: genUUID(),
      order_id: order.id,
      customer_id: order.customer_id,
      total_amount: totalAmount,
      payment_method: paymentMethod,
      created_at: new Date().toISOString(),
      items: (order.items || []).map((item) => ({
        id: genUUID(),
        sale_id: "",
        brick_type_id: item.brick_type_id,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
    };

    if (newSale.items) {
      newSale.items.forEach((i) => (i.sale_id = newSale.id));
    }

    this.sales.unshift(newSale);

    this.addCashLedgerEntry({
      movement_date: getTodayDateString(),
      description: `Venta desde Pedido #${order.id.slice(-6)} - ${paymentMethod.toUpperCase()}`,
      amount: newSale.total_amount,
      category: "venta",
      reference_type: "sale",
      reference_id: newSale.id,
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
      window.dispatchEvent(new CustomEvent("erp_sales_updated"));
      window.dispatchEvent(new CustomEvent("erp_cash_updated"));
    }

    const cust = this.customers.find((c) => c.id === order.customer_id);
    AuditLogger.log({
      action: "CREATE",
      severity: "high",
      module: "ventas",
      entity_id: newSale.id,
      description: `Pedido #${order.id.slice(-6)} convertido a venta final por Bs ${newSale.total_amount.toLocaleString()} a ${cust?.name || "Cliente"} (Pago: ${paymentMethod.toUpperCase()})`,
      details: { order_id: order.id, total_amount: newSale.total_amount },
    });
    
    return newSale;
  }

  cancelOrder(orderId: string): Order | null {
    const orderIndex = this.orders.findIndex(o => o.id === orderId);
    if (orderIndex === -1) return null;
    
    const order = this.orders[orderIndex];
    order.status = "cancelado";
    order.delivery_status = "cancelado";
    order.operational_status = "cancelado";
    
    // Solo restaurar inventario físico si este pedido ya había generado una salida de bodega
    const hadPhysicalDeduction = this.movements.some(
      (m) => m.reference_id === order.id && (m.reference_type === "order_delivery" || m.reference_type === "order")
    );
    const alreadyRestored = this.movements.some(
      (m) => m.reference_id === order.id && m.reference_type === "order_cancellation"
    );

    if (hadPhysicalDeduction && !alreadyRestored) {
      (order.items || []).forEach(item => {
        this.addInventoryMovement({
          brick_type_id: item.brick_type_id,
          movement_type: "entrada",
          quantity: item.quantity,
          to_location: "bodega_terminado",
          reference_id: order.id,
          reference_type: "order_cancellation",
        });
      });
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "high",
      module: "ventas",
      entity_id: orderId,
      description: `Cancelación de pedido #${order.id.slice(-6)} y liberación de reserva`,
    });
    
    return order;
  }

  deleteOrder(orderId: string, skipSync = false): boolean {
    const idx = this.orders.findIndex((o) => o.id === orderId);
    if (idx === -1) return false;
    const order = this.orders[idx];
    this.orders.splice(idx, 1);

    if (!skipSync) {
      supabaseSync.pushChange("orders", "delete", undefined, orderId);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_orders_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "ventas",
      entity_id: orderId,
      description: `Eliminación definitiva de pedido #${order.id.slice(-6).toUpperCase()} (${order.customer?.name || "Cliente"})`,
    });

    return true;
  }

  // PAYROLL & ADVANCES
  getPayrollPeriods() {
    return [...this.payrollPeriods].sort((a, b) => b.start_date.localeCompare(a.start_date));
  }

  createPayrollPeriod(frequency: "semanal" | "quincenal" | "mensual", startDate: string, endDate: string) {
    const newPeriod: PayrollPeriod = {
      id: genUUID(),
      frequency,
      start_date: startDate,
      end_date: endDate,
      status: "abierto",
      created_at: new Date().toISOString(),
    };
    this.payrollPeriods.unshift(newPeriod);

    // Sincronización automática a Supabase
    supabaseSync.pushChange("payroll_periods", "insert", newPeriod, newPeriod.id);

    // Pre-generar automáticamente detalles de planilla para todos los empleados activos de la nómina
    this.getPayrollDetails(newPeriod.id);

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "nomina",
      entity_id: newPeriod.id,
      description: `Apertura de nuevo periodo de planilla ${frequency.toUpperCase()}: del ${startDate} al ${endDate}`,
      details: { frequency, startDate, endDate },
    });

    return newPeriod;
  }

  getPayrollDetails(periodId: string) {
    this.getEmployees();
    const period = this.payrollPeriods.find((p) => p.id === periodId);
    const isWeekly = period?.frequency === "semanal";

    // Asegurar que TODOS los empleados activos de la nómina estén en la planilla
    const activeEmployees = this.employees.filter((e) => e.active);
    let changed = false;

    activeEmployees.forEach((emp) => {
      const exists = this.payrollDetails.some(
        (pd) => pd.period_id === periodId && pd.employee_id === emp.id
      );
      if (!exists) {
        const base = emp.base_salary || 2750;
        const hireDate = emp.hire_date ? new Date(emp.hire_date) : new Date();
        const now = new Date();
        let years = now.getFullYear() - hireDate.getFullYear();
        const m = now.getMonth() - hireDate.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < hireDate.getDate())) {
          years--;
        }
        years = Math.max(0, years);
        const antPct = emp.antiquity_bonus_pct !== undefined ? emp.antiquity_bonus_pct : (years >= 2 ? 5 : 0);
        const antiquity = Number(((base * antPct) / 100).toFixed(2));
        const frontier = emp.frontier_bonus !== undefined && emp.frontier_bonus !== null ? emp.frontier_bonus : Number((base * 0.20).toFixed(2));
        let prodBonus = 0;

        if (emp.contract_type === "destajo") {
          const empBatches = this.batches.filter((b) => b.operator_id === emp.id);
          const totalQty = empBatches.reduce((sum, b) => sum + (b.quantity_produced || 0), 0);
          const rate = emp.rate_per_thousand || 150;
          prodBonus = totalQty > 0 ? Number(((totalQty / 1000) * rate).toFixed(2)) : 0;
        }

        const totalEarned = Number((base + prodBonus + antiquity + frontier).toFixed(2));
        const deductions = 0;
        const quincenaAmount = Number((totalEarned * 0.50).toFixed(2));
        const advances = 0;
        const netPay = Number((quincenaAmount - advances).toFixed(2));

        const newDetail: PayrollDetail = {
          id: `pay-${Date.now()}-${emp.id}`,
          period_id: periodId,
          employee_id: emp.id,
          base_amount: base,
          antiquity_bonus: antiquity,
          frontier_bonus: frontier,
          production_bonus: prodBonus,
          total_earned: totalEarned,
          deductions: deductions,
          quincena_amount: quincenaAmount,
          mid_period_advance: 0,
          personal_advances: advances,
          net_pay: netPay,
          paid: false,
          signed: false,
        };
        this.payrollDetails.push(newDetail);
        changed = true;
      }
    });

    if (changed) {
      this.savePayrollDetailsToStorage();
    }

    return this.payrollDetails
      .filter((pd) => pd.period_id === periodId)
      .map((pd) => ({
        ...pd,
        employee: this.employees.find((e) => e.id === pd.employee_id),
      }))
      .filter((pd) => Boolean(pd.employee && pd.employee.active));
  }

  updatePayrollDetail(detailId: string, updates: Partial<PayrollDetail>) {
    const pd = this.payrollDetails.find((d) => d.id === detailId);
    if (!pd) return null;

    Object.assign(pd, updates);

    // Auto-recalculate amounts if components changed
    if (
      updates.base_amount !== undefined ||
      updates.antiquity_bonus !== undefined ||
      updates.frontier_bonus !== undefined ||
      updates.production_bonus !== undefined
    ) {
      if (updates.total_earned === undefined) {
        pd.total_earned = Number(
          (
            (pd.base_amount || 0) +
            (pd.antiquity_bonus || 0) +
            (pd.frontier_bonus || 0) +
            (pd.production_bonus || 0)
          ).toFixed(2)
        );
      }
    }

    if (
      updates.quincena_amount === undefined &&
      (updates.base_amount !== undefined ||
        updates.production_bonus !== undefined ||
        updates.antiquity_bonus !== undefined ||
        updates.frontier_bonus !== undefined ||
        updates.deductions !== undefined)
    ) {
      pd.quincena_amount = Number((pd.total_earned * 0.5).toFixed(2));
    }

    if (
      updates.net_pay === undefined &&
      (updates.quincena_amount !== undefined ||
        updates.personal_advances !== undefined ||
        updates.deductions !== undefined ||
        updates.base_amount !== undefined)
    ) {
      const q = pd.quincena_amount ?? Number((pd.total_earned * 0.5).toFixed(2));
      pd.net_pay = Math.max(0, Number((q - (pd.personal_advances || 0)).toFixed(2)));
    }

    this.savePayrollDetailsToStorage();

    // Sincronización automática a Supabase
    supabaseSync.pushChange("payroll_details", "update", updates, detailId);

    const emp = this.employees.find((e) => e.id === pd.employee_id);
    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "nomina",
      entity_id: detailId,
      description: `Detalle de planilla modificado para ${emp?.full_name || "Empleado"}: Líquido pagable Bs ${pd.net_pay?.toLocaleString()}`,
      details: updates,
    });

    return pd;
  }

  calculateEmployeeProductionBonus(employeeId: string): number {
    const emp = this.employees.find((e) => e.id === employeeId);
    if (!emp) return 0;
    const empBatches = this.batches.filter((b) => b.operator_id === employeeId);
    const totalQty = empBatches.reduce((sum, b) => sum + (b.quantity_produced || 0), 0);
    const rate = emp.rate_per_thousand || 150;
    return totalQty > 0 ? Number(((totalQty / 1000) * rate).toFixed(2)) : 0;
  }

  addEmployeeToPayroll(data: {
    period_id: string;
    employee_id: string;
    base_amount: number;
    antiquity_bonus: number;
    frontier_bonus: number;
    production_bonus: number;
    total_earned: number;
    deductions: number;
    quincena_amount: number;
    personal_advances: number;
    net_pay: number;
  }) {
    let detail = this.payrollDetails.find(
      (pd) => pd.period_id === data.period_id && pd.employee_id === data.employee_id
    );

    if (detail) {
      Object.assign(detail, data);
    } else {
      detail = {
        id: `pay-${Date.now()}-${data.employee_id}`,
        ...data,
        mid_period_advance: 0,
        paid: false,
        signed: false,
      };
      this.payrollDetails.push(detail);
    }

    this.savePayrollDetailsToStorage();

    const emp = this.employees.find((e) => e.id === data.employee_id);
    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "nomina",
      entity_id: detail.id,
      description: `Asignación de planilla para ${emp?.full_name || "Empleado"}: Total ganado Bs ${data.total_earned.toLocaleString()}, Líquido pagable Bs ${data.net_pay.toLocaleString()}`,
      details: data,
    });

    return detail;
  }

  removeEmployeeFromPayroll(detailId: string, skipSync = false) {
    const pd = this.payrollDetails.find((p) => p.id === detailId);
    const emp = pd ? this.employees.find((e) => e.id === pd.employee_id) : null;
    this.payrollDetails = this.payrollDetails.filter((p) => p.id !== detailId);
    this.savePayrollDetailsToStorage();

    if (!skipSync) {
      supabaseSync.pushChange("payroll_details", "delete", undefined, detailId);
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "medium",
      module: "nomina",
      entity_id: detailId,
      description: `Remoción de empleado de planilla: ${emp?.full_name || detailId}`,
    });
  }

  addEmployeeAdvance(advance: Omit<EmployeeAdvance, "id" | "created_at">) {
    const newAdv: EmployeeAdvance = {
      ...advance,
      id: genUUID(),
      created_at: new Date().toISOString(),
    };
    this.advances.unshift(newAdv);

    // Sincronización automática a Supabase
    supabaseSync.pushChange("employee_advances", "insert", newAdv, newAdv.id);

    // Sumar a personal_advances en el detalle de planilla activo del empleado
    const detail = this.payrollDetails.find(
      (pd) => pd.employee_id === advance.employee_id && 
              (!advance.period_id || pd.period_id === advance.period_id) && 
              !pd.paid
    );

    if (detail) {
      detail.personal_advances += advance.amount;
      const q = detail.quincena_amount ?? Number((detail.total_earned * 0.5).toFixed(2));
      detail.net_pay = Math.max(0, Number((q - detail.personal_advances).toFixed(2)));
      this.savePayrollDetailsToStorage();
    } else if (advance.period_id) {
      // Si el empleado no estaba en esta planilla, lo agregamos con sus valores base en cero
      const newDetail: PayrollDetail = {
        id: `pd-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        period_id: advance.period_id,
        employee_id: advance.employee_id,
        base_amount: 0,
        production_bonus: 0,
        antiquity_bonus: 0,
        frontier_bonus: 0,
        total_earned: 0,
        deductions: 0,
        quincena_amount: 0,
        mid_period_advance: 0,
        personal_advances: advance.amount,
        net_pay: -advance.amount,
        paid: false,
        signed: false
      };
      this.payrollDetails.push(newDetail);
      this.savePayrollDetailsToStorage();
    }

    // Registrar egreso automático en Caja General
    const emp = this.employees.find((e) => e.id === advance.employee_id);
    this.addCashLedgerEntry({
      movement_date: advance.advance_date,
      description: `Anticipo de sueldo: ${emp?.full_name || "Empleado"} - ${advance.reason || "Sin motivo"}`,
      amount: -advance.amount,
      category: "anticipo",
      reference_type: "employee_advances",
      reference_id: newAdv.id,
    });

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "caja",
      entity_id: newAdv.id,
      description: `Anticipo de sueldo de Bs ${advance.amount.toLocaleString()} concedido a ${emp?.full_name || "Empleado"} (${advance.reason || "Sin motivo"})`,
      details: advance,
    });

    return newAdv;
  }

  markPayrollAsPaid(detailId: string) {
    const pd = this.payrollDetails.find((d) => d.id === detailId);
    if (pd) {
      pd.paid = true;
      pd.signed = true;
      this.savePayrollDetailsToStorage();
      const emp = this.employees.find((e) => e.id === pd.employee_id);

      // Descontar pago final de planilla en Caja General
      this.addCashLedgerEntry({
        movement_date: getTodayDateString(),
        description: `Pago planilla final: ${emp?.full_name || "Empleado"}`,
        amount: -pd.net_pay,
        category: "planilla",
        reference_type: "payroll_details",
        reference_id: pd.id,
      });

      AuditLogger.log({
        action: "UPDATE",
        severity: "high",
        module: "nomina",
        entity_id: detailId,
        description: `Pago y liquidación final de planilla para ${emp?.full_name || "Empleado"} por Bs ${pd.net_pay.toLocaleString()}`,
        details: { employee_id: pd.employee_id, net_pay: pd.net_pay },
      });
    }
  }

  // CASH LEDGER (CAJA GENERAL)
  getCashLedger() {
    return [...this.cashLedger].sort((a, b) => {
      const dateCmp = b.movement_date.localeCompare(a.movement_date);
      if (dateCmp !== 0) return dateCmp;
      return (b.created_at || "").localeCompare(a.created_at || "");
    });
  }

  addCashLedgerEntry(entry: Omit<CashLedgerEntry, "id" | "created_at">): CashLedgerEntry {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const safeReferenceId =
      entry.reference_id && uuidRegex.test(entry.reference_id) ? entry.reference_id : undefined;

    const newEntry: CashLedgerEntry = {
      account_type: "efectivo",
      ...entry,
      reference_id: safeReferenceId,
      id: genUUID(),
      created_at: new Date().toISOString(),
    };
    this.cashLedger.unshift(newEntry);

    // Sincronización automática a Supabase
    supabaseSync.pushChange("cash_ledger", "insert", newEntry, newEntry.id);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_cash_updated"));
    }

    AuditLogger.log({
      action: "CREATE",
      severity: Math.abs(entry.amount) >= 5000 ? "high" : "medium",
      module: "caja",
      entity_id: newEntry.id,
      description: `Movimiento de caja [${entry.category.toUpperCase()}]: ${entry.amount >= 0 ? "+" : ""}Bs ${entry.amount.toLocaleString()} — ${entry.description}`,
      details: newEntry,
    });

    return newEntry;
  }

  updateCashLedgerEntry(
    entryId: string,
    updates: Partial<Omit<CashLedgerEntry, "id" | "created_at">>
  ): CashLedgerEntry | null {
    const idx = this.cashLedger.findIndex((e) => e.id === entryId);
    if (idx === -1) return null;
    const previous = this.cashLedger[idx];
    const updated: CashLedgerEntry = { ...previous, ...updates };
    this.cashLedger[idx] = updated;

    supabaseSync.pushChange("cash_ledger", "update", updated, entryId);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_cash_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "caja",
      entity_id: entryId,
      description: `Movimiento de caja EDITADO [${updated.category.toUpperCase()}]: Bs ${updated.amount.toLocaleString()} — ${updated.description}`,
      details: { before: previous, after: updated },
    });

    return updated;
  }

  voidCashLedgerEntry(entryId: string, skipSync = false): boolean {
    const idx = this.cashLedger.findIndex((e) => e.id === entryId);
    if (idx === -1) return false;
    const [removed] = this.cashLedger.splice(idx, 1);

    if (!skipSync) {
      supabaseSync.pushChange("cash_ledger", "delete", undefined, entryId);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_cash_updated"));
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "caja",
      entity_id: entryId,
      description: `Movimiento de caja ANULADO [${removed.category.toUpperCase()}]: Bs ${removed.amount.toLocaleString()} — ${removed.description}`,
      details: removed,
    });

    return true;
  }

  getCashRunningBalance(): number {
    return this.cashLedger.reduce((acc, curr) => acc + curr.amount, 0);
  }

  // ==========================================
  // HORNOS: INGRESO, CONTROL Y SALIDA (DESHORNE)
  // ==========================================
  getHornoCycles(filter?: { status?: string; horno?: string }) {
    let list = this.hornoCycles.map((c) => ({
      ...c,
      brick_type: this.brickTypes.find((bt) => bt.id === c.brick_type_id),
      quemador: this.employees.find((e) => e.id === c.quemador_id),
    }));

    if (filter?.status && filter.status !== "todos") {
      list = list.filter((c) => c.status === filter.status);
    }
    if (filter?.horno && filter.horno !== "todos") {
      list = list.filter((c) => c.horno_number === filter.horno);
    }

    return list.sort((a, b) => b.fecha_ingreso.localeCompare(a.fecha_ingreso));
  }

  addHornoIngreso(data: Omit<HornoCycle, "id" | "created_at" | "folio">): HornoCycle {
    const nextFolioNum = 200 + this.hornoCycles.length + 1;
    const normalizedItems: HornoCycleItem[] =
      data.items && data.items.length > 0
        ? data.items.map((it) => ({
            ...it,
            brick_name:
              it.brick_name || this.brickTypes.find((b) => b.id === it.brick_type_id)?.name,
          }))
        : [
            {
              brick_type_id: data.brick_type_id,
              brick_name: this.brickTypes.find((b) => b.id === data.brick_type_id)?.name,
              cantidad_ingreso: data.cantidad_ingreso,
            },
          ];

    const totalIngreso = normalizedItems.reduce((sum, it) => sum + (it.cantidad_ingreso || 0), 0);

    const newCycle: HornoCycle = {
      ...data,
      brick_type_id: normalizedItems[0]?.brick_type_id || data.brick_type_id,
      cantidad_ingreso: totalIngreso,
      items: normalizedItems,
      id: `cycle-${Date.now()}`,
      folio: `HRN-${String(nextFolioNum).padStart(4, "0")}`,
      created_at: new Date().toISOString(),
    };
    this.hornoCycles.unshift(newCycle);

    // Movimiento de inventario por cada tipo de ladrillo: Traslado patio_secado -> horno
    normalizedItems.forEach((it) => {
      if (it.cantidad_ingreso > 0) {
        this.addInventoryMovement({
          brick_type_id: it.brick_type_id,
          movement_type: "traslado",
          quantity: it.cantidad_ingreso,
          from_location: "patio_secado",
          to_location: "horno",
          reference_id: newCycle.id,
          reference_type: "horno_ingreso",
        });
      }
    });

    this.syncHornoStockWithCycles();
    this.reconcileProductionOrders();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    const summaryBricks = normalizedItems
      .map((it) => `${it.cantidad_ingreso.toLocaleString()} ${it.brick_name || "Ladrillo"}`)
      .join(", ");
    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "produccion_hornos",
      entity_id: newCycle.id,
      description: `Carga e ingreso a horno ${newCycle.horno_number} (${newCycle.folio}): ${summaryBricks}`,
      details: { folio: newCycle.folio, horno: newCycle.horno_number, cantidad: totalIngreso, items: normalizedItems },
    });

    return newCycle;
  }

  /**
   * Programa una horneada directamente desde Gestión de Pedidos cuando no hay stock suficiente en bodega.
   * No descuenta stock de patio_secado hasta que el ciclo ingrese físicamente al horno.
   */
  scheduleHornoForOrder(params: {
    horno_number: string;
    fecha_ingreso: string;
    brick_type_id: string;
    cantidad_ingreso: number;
    quemador_id?: string;
    customer_name?: string;
    delivery_date?: string;
    notes?: string;
  }): HornoCycle {
    const nextFolioNum = 200 + this.hornoCycles.length + 1;
    const brickName = this.brickTypes.find((b) => b.id === params.brick_type_id)?.name || "Ladrillo";
    const fallbackQuemador =
      this.employees.find(
        (e) =>
          e.active &&
          (e.position.toLowerCase().includes("quemador") || e.position.toLowerCase().includes("horno"))
      )?.id ||
      this.employees.find((e) => e.active)?.id ||
      this.employees[0]?.id ||
      "";
    const quemadorId = params.quemador_id || fallbackQuemador;

    const noteParts = [
      params.customer_name ? `Cliente: ${params.customer_name}` : null,
      params.delivery_date ? `Entrega comprometida: ${params.delivery_date}` : null,
      params.notes?.trim() || null,
    ].filter(Boolean);

    const newCycle: HornoCycle = {
      id: genUUID(),
      folio: `HRN-${String(nextFolioNum).padStart(4, "0")}`,
      horno_number: params.horno_number,
      fecha_ingreso: params.fecha_ingreso,
      hora_ingreso: new Date().toTimeString().substring(0, 5),
      brick_type_id: params.brick_type_id,
      cantidad_ingreso: params.cantidad_ingreso,
      items: [
        {
          brick_type_id: params.brick_type_id,
          brick_name: brickName,
          cantidad_ingreso: params.cantidad_ingreso,
        },
      ],
      quemador_id: quemadorId,
      combustible: "Gas Natural & Biomasa",
      temperatura_estimada: 950,
      status: "cargando",
      notes: noteParts.join(" • ") || "Programado desde Gestión de Pedidos",
      created_at: new Date().toISOString(),
    };

    this.hornoCycles.unshift(newCycle);
    this.saveCachedList("erp_horno_cycles", this.hornoCycles);

    if (quemadorId) {
      supabaseSync.pushChange("horno_cycles", "insert", newCycle, newCycle.id);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_horno_cycles_updated"));
    }

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "produccion_hornos",
      entity_id: newCycle.id,
      description: `Programación de horneado desde Pedido (${newCycle.folio} - ${newCycle.horno_number}): ${params.cantidad_ingreso.toLocaleString()} ${brickName}`,
      details: {
        folio: newCycle.folio,
        horno: newCycle.horno_number,
        cantidad: params.cantidad_ingreso,
        customer_name: params.customer_name,
        delivery_date: params.delivery_date,
      },
    });

    return newCycle;
  }

  updateHornoSalida(
    id: string,
    salidaData: {
      fecha_salida: string;
      hora_salida: string;
      cantidad_salida_primera: number;
      cantidad_salida_segunda: number;
      cantidad_merma: number;
      items?: HornoCycleItem[];
      supervisor?: string;
      notes?: string;
    }
  ): HornoCycle | null {
    const idx = this.hornoCycles.findIndex((c) => c.id === id);
    if (idx === -1) return null;

    const cycle = this.hornoCycles[idx];
    const itemsSalida = salidaData.items && salidaData.items.length > 0 ? salidaData.items : null;

    const sumPrimera = itemsSalida
      ? itemsSalida.reduce((s, it) => s + (it.cantidad_salida_primera || 0), 0)
      : salidaData.cantidad_salida_primera;
    const sumSegunda = itemsSalida
      ? itemsSalida.reduce((s, it) => s + (it.cantidad_salida_segunda || 0), 0)
      : salidaData.cantidad_salida_segunda;
    const sumMerma = itemsSalida
      ? itemsSalida.reduce((s, it) => s + (it.cantidad_merma || 0), 0)
      : salidaData.cantidad_merma;

    const total_salida = sumPrimera + sumSegunda + sumMerma;
    const rendimiento_pct =
      cycle.cantidad_ingreso > 0
        ? Number(((sumPrimera / cycle.cantidad_ingreso) * 100).toFixed(1))
        : 0;
    const merma_pct =
      cycle.cantidad_ingreso > 0
        ? Number(((sumMerma / cycle.cantidad_ingreso) * 100).toFixed(1))
        : 0;

    const updated: HornoCycle = {
      ...cycle,
      ...salidaData,
      cantidad_salida_primera: sumPrimera,
      cantidad_salida_segunda: sumSegunda,
      cantidad_merma: sumMerma,
      items: itemsSalida || cycle.items,
      total_salida,
      rendimiento_pct,
      merma_pct,
      status: "finalizado",
    };

    this.hornoCycles[idx] = updated;

    // Movimiento de inventario por cada tipo de ladrillo: 'horno' -> 'bodega_terminado' y merma
    if (itemsSalida) {
      itemsSalida.forEach((it) => {
        const buenos = (it.cantidad_salida_primera || 0) + (it.cantidad_salida_segunda || 0);
        if (buenos > 0) {
          this.addInventoryMovement({
            brick_type_id: it.brick_type_id,
            movement_type: "traslado",
            quantity: buenos,
            from_location: "horno",
            to_location: "bodega_terminado",
            reference_id: cycle.id,
            reference_type: "horno_salida",
          });
        }
        if ((it.cantidad_merma || 0) > 0) {
          this.addInventoryMovement({
            brick_type_id: it.brick_type_id,
            movement_type: "salida",
            quantity: it.cantidad_merma || 0,
            from_location: "horno",
            reference_id: cycle.id,
            reference_type: "horno_merma",
          });
        }
      });
    } else {
      const totalBuenos = sumPrimera + sumSegunda;
      if (totalBuenos > 0) {
        this.addInventoryMovement({
          brick_type_id: cycle.brick_type_id,
          movement_type: "traslado",
          quantity: totalBuenos,
          from_location: "horno",
          to_location: "bodega_terminado",
          reference_id: cycle.id,
          reference_type: "horno_salida",
        });
      }
      if (sumMerma > 0) {
        this.addInventoryMovement({
          brick_type_id: cycle.brick_type_id,
          movement_type: "salida",
          quantity: sumMerma,
          from_location: "horno",
          reference_id: cycle.id,
          reference_type: "horno_merma",
        });
      }
    }

    this.syncHornoStockWithCycles();
    this.reconcileProductionOrders();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "high",
      module: "produccion_hornos",
      entity_id: id,
      description: `Deshorne concluido en ${cycle.horno_number} (${cycle.folio}): Primera: ${sumPrimera.toLocaleString()} unid. | Segunda: ${sumSegunda.toLocaleString()} unid. | Merma: ${sumMerma.toLocaleString()} unid. (Rendimiento: ${rendimiento_pct}%)`,
      details: { ...salidaData, cantidad_salida_primera: sumPrimera, cantidad_salida_segunda: sumSegunda, cantidad_merma: sumMerma, rendimiento_pct, merma_pct },
    });

    return updated;
  }

  updateHornoStatus(id: string, status: HornoStatus): HornoCycle | null {
    const idx = this.hornoCycles.findIndex((c) => c.id === id);
    if (idx === -1) return null;
    const prevStatus = this.hornoCycles[idx].status;
    this.hornoCycles[idx].status = status;

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "produccion_hornos",
      entity_id: id,
      description: `Horno ${this.hornoCycles[idx].horno_number} cambió a estado/fase: "${status.toUpperCase()}"`,
      details: { horno: this.hornoCycles[idx].horno_number, status, previous_status: prevStatus },
    });

    return this.hornoCycles[idx];
  }

  updateHornoCycleRecord(
    id: string,
    updates: {
      horno_number: string;
      fecha: string;
      brick_type_id: string;
      cantidad: number;
      cantidad_merma: number;
      status: HornoStatus;
    }
  ): boolean {
    const brickName = this.brickTypes.find((b) => b.id === updates.brick_type_id)?.name || "Ladrillo";
    const cycleIdx = this.hornoCycles.findIndex((c) => c.id === id);

    if (cycleIdx !== -1) {
      const cycle = this.hornoCycles[cycleIdx];
      cycle.horno_number = updates.horno_number;
      cycle.brick_type_id = updates.brick_type_id;
      cycle.status = updates.status;
      cycle.cantidad_merma = updates.cantidad_merma;
      if (updates.status === "finalizado") {
        cycle.fecha_salida = updates.fecha;
        cycle.cantidad_salida_primera = updates.cantidad;
      } else {
        cycle.fecha_ingreso = updates.fecha;
        cycle.cantidad_ingreso = updates.cantidad;
      }
      cycle.items = [
        {
          brick_type_id: updates.brick_type_id,
          brick_name: brickName,
          cantidad_ingreso: cycle.cantidad_ingreso || updates.cantidad,
          cantidad_salida_primera: cycle.cantidad_salida_primera,
          cantidad_merma: updates.cantidad_merma,
        },
      ];

      this.saveCachedList("erp_horno_cycles", this.hornoCycles);
      supabaseSync.pushChange(
        "horno_cycles",
        "update",
        {
          horno_number: cycle.horno_number,
          brick_type_id: cycle.brick_type_id,
          status: cycle.status,
          fecha_ingreso: cycle.fecha_ingreso,
          fecha_salida: cycle.fecha_salida || null,
          cantidad_ingreso: cycle.cantidad_ingreso,
          cantidad_salida_primera: cycle.cantidad_salida_primera ?? null,
          cantidad_merma: cycle.cantidad_merma ?? 0,
          items: cycle.items,
        },
        cycle.id
      );
    } else {
      const parts = id.split("|");
      this.movements.forEach((m) => {
        const ref = m.reference_type || "";
        const isHornoMov =
          ref.startsWith("horno_ingreso:") ||
          ref.startsWith("horno_salida:") ||
          ref.startsWith("horno_merma:");
        if (!isHornoMov) return;
        const mHorno = ref.split(":")[1] || "Horno 1";
        const mDate = (m.created_at || "").split("T")[0];
        const matches =
          m.reference_id === id ||
          (parts.length === 3 &&
            mHorno === parts[0] &&
            mDate === parts[1] &&
            m.brick_type_id === parts[2]);
        if (!matches) return;

        const prefix = ref.split(":")[0];
        m.reference_type = `${prefix}:${updates.horno_number}`;
        m.brick_type_id = updates.brick_type_id;
        m.created_at = this.toHornoMovementTimestamp(updates.fecha);
        if (prefix === "horno_merma") {
          m.quantity = updates.cantidad_merma;
        } else {
          m.quantity = updates.cantidad;
        }
        supabaseSync.pushChange(
          "inventory_movements",
          "update",
          {
            reference_type: m.reference_type,
            brick_type_id: m.brick_type_id,
            quantity: m.quantity,
            created_at: m.created_at,
          },
          m.id
        );
      });
      this.saveCachedList("erp_inventory_movements", this.movements);
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_horno_cycles_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "medium",
      module: "produccion_hornos",
      entity_id: id,
      description: `Edición de registro de horno (${updates.horno_number} - ${brickName}): ${updates.cantidad.toLocaleString()} un.`,
      details: updates,
    });

    return true;
  }

  deleteHornoCycleRecord(id: string): boolean {
    const cycleIdx = this.hornoCycles.findIndex((c) => c.id === id);
    if (cycleIdx !== -1) {
      this.hornoCycles.splice(cycleIdx, 1);
      this.saveCachedList("erp_horno_cycles", this.hornoCycles);
      supabaseSync.pushChange("horno_cycles", "delete", undefined, id);
    }

    const parts = id.split("|");
    const removedMovIds: string[] = [];
    this.movements = this.movements.filter((m) => {
      const ref = m.reference_type || "";
      const isHornoMov =
        ref.startsWith("horno_ingreso:") ||
        ref.startsWith("horno_salida:") ||
        ref.startsWith("horno_merma:");
      if (!isHornoMov) return true;
      const mHorno = ref.split(":")[1] || "Horno 1";
      const mDate = (m.created_at || "").split("T")[0];
      const matches =
        m.reference_id === id ||
        (parts.length === 3 &&
          mHorno === parts[0] &&
          mDate === parts[1] &&
          m.brick_type_id === parts[2]);
      if (matches) {
        removedMovIds.push(m.id);
        return false;
      }
      return true;
    });

    if (removedMovIds.length > 0) {
      this.saveCachedList("erp_inventory_movements", this.movements);
      removedMovIds.forEach((mId) => {
        supabaseSync.pushChange("inventory_movements", "delete", undefined, mId);
      });
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_horno_cycles_updated"));
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "produccion_hornos",
      entity_id: id,
      description: `Eliminación de registro en historial de hornos (ID: ${id})`,
      details: { id, removed_movements: removedMovIds.length },
    });

    return true;
  }

  private toHornoMovementTimestamp(dateStr: string): string {
    if (!dateStr) return new Date().toISOString();
    const today = new Date().toISOString().split("T")[0];
    if (dateStr === today) return new Date().toISOString();
    return `${dateStr}T12:00:00.000Z`;
  }

  registerDailyHornoEnhorne(params: {
    hornoNumber: string;
    fecha: string;
    brickTypeId: string;
    quantity: number;
    userId?: string;
    userName?: string;
  }): { success: boolean; error?: string; cycle?: HornoCycle } {
    const qty = Math.floor(Number(params.quantity) || 0);
    if (qty <= 0) {
      return { success: false, error: "La cantidad a enhornar debe ser mayor a 0." };
    }

    const brick = this.brickTypes.find((b) => b.id === params.brickTypeId);
    const brickName = brick?.name || "Ladrillo";

    let activeCycle = this.hornoCycles.find(
      (c) => c.horno_number === params.hornoNumber && c.status !== "finalizado"
    );

    if (activeCycle) {
      const currentItems: HornoCycleItem[] =
        activeCycle.items && activeCycle.items.length > 0
          ? activeCycle.items.map((it) => ({ ...it }))
          : [
              {
                brick_type_id: activeCycle.brick_type_id,
                brick_name:
                  this.brickTypes.find((b) => b.id === activeCycle!.brick_type_id)?.name || "Ladrillo",
                cantidad_ingreso: activeCycle.cantidad_ingreso,
              },
            ];

      const existingItem = currentItems.find((it) => it.brick_type_id === params.brickTypeId);
      if (existingItem) {
        existingItem.cantidad_ingreso += qty;
      } else {
        currentItems.push({
          brick_type_id: params.brickTypeId,
          brick_name: brickName,
          cantidad_ingreso: qty,
        });
      }

      activeCycle.items = currentItems;
      activeCycle.cantidad_ingreso = currentItems.reduce((s, it) => s + (it.cantidad_ingreso || 0), 0);
      this.saveCachedList("erp_horno_cycles", this.hornoCycles);
      supabaseSync.pushChange(
        "horno_cycles",
        "update",
        {
          items: activeCycle.items,
          cantidad_ingreso: activeCycle.cantidad_ingreso,
        },
        activeCycle.id
      );
    } else {
      const nextFolioNum = 200 + this.hornoCycles.length + 1;
      const quemadorId =
        this.employees.find(
          (e) =>
            e.active &&
            (e.position.toLowerCase().includes("quemador") || e.position.toLowerCase().includes("horno"))
        )?.id ||
        this.employees[0]?.id ||
        "";

      const newCycle: HornoCycle = {
        id: genUUID(),
        folio: `HRN-${String(nextFolioNum).padStart(4, "0")}`,
        horno_number: params.hornoNumber,
        fecha_ingreso: params.fecha,
        hora_ingreso: new Date().toTimeString().substring(0, 5),
        brick_type_id: params.brickTypeId,
        cantidad_ingreso: qty,
        items: [
          {
            brick_type_id: params.brickTypeId,
            brick_name: brickName,
            cantidad_ingreso: qty,
          },
        ],
        quemador_id: quemadorId,
        combustible: "Gas Natural & Biomasa",
        temperatura_estimada: 950,
        status: "en_quema",
        supervisor: params.userName || undefined,
        created_at: new Date().toISOString(),
      };
      this.hornoCycles.unshift(newCycle);
      activeCycle = newCycle;
      this.saveCachedList("erp_horno_cycles", this.hornoCycles);
      if (quemadorId) {
        supabaseSync.pushChange("horno_cycles", "insert", newCycle, newCycle.id);
      }
    }

    // Descuenta de Patio Secado y suma a En Horno
    this.addInventoryMovement({
      brick_type_id: params.brickTypeId,
      movement_type: "traslado",
      quantity: qty,
      from_location: "patio_secado",
      to_location: "horno",
      reference_id: activeCycle.id,
      reference_type: `horno_ingreso:${params.hornoNumber}`,
      created_by: params.userId,
      created_at: this.toHornoMovementTimestamp(params.fecha),
    });

    this.syncHornoStockWithCycles();
    this.saveCachedList("erp_inventory_stock", this.stock);
    this.reconcileProductionOrders();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "CREATE",
      severity: "medium",
      module: "produccion_hornos",
      entity_id: activeCycle.id,
      description: `Enhorne diario en ${params.hornoNumber} (${params.fecha}): +${qty.toLocaleString()} unid. de ${brickName}`,
      details: {
        horno: params.hornoNumber,
        fecha: params.fecha,
        brick_type_id: params.brickTypeId,
        quantity: qty,
        user: params.userName,
      },
    });

    return { success: true, cycle: activeCycle };
  }

  registerDailyHornoDeshorne(params: {
    hornoNumber: string;
    fecha: string;
    brickTypeId: string;
    primeraQty: number;
    mermaQty: number;
    userId?: string;
    userName?: string;
  }): { success: boolean; error?: string } {
    const primera = Math.max(0, Math.floor(Number(params.primeraQty) || 0));
    const merma = Math.max(0, Math.floor(Number(params.mermaQty) || 0));
    const total = primera + merma;

    if (total <= 0) {
      return { success: false, error: "Ingresa una cantidad de Primera o Merma mayor a 0." };
    }

    const activeCycles = this.hornoCycles.filter(
      (c) => c.horno_number === params.hornoNumber && c.status !== "finalizado"
    );

    const brickName = this.brickTypes.find((b) => b.id === params.brickTypeId)?.name || "Ladrillo";

    let remainingToDeduct = total;
    let referenceId = activeCycles[0]?.id;

    for (const cycle of activeCycles) {
      if (remainingToDeduct <= 0) break;
      const items: HornoCycleItem[] =
        cycle.items && cycle.items.length > 0
          ? cycle.items.map((it) => ({ ...it }))
          : [
              {
                brick_type_id: cycle.brick_type_id,
                brick_name:
                  this.brickTypes.find((b) => b.id === cycle.brick_type_id)?.name || "Ladrillo",
                cantidad_ingreso: cycle.cantidad_ingreso,
              },
            ];

      const item = items.find((it) => it.brick_type_id === params.brickTypeId);
      if (!item || item.cantidad_ingreso <= 0) continue;

      const deductHere = Math.min(item.cantidad_ingreso, remainingToDeduct);
      item.cantidad_ingreso -= deductHere;
      remainingToDeduct -= deductHere;
      referenceId = cycle.id;

      const cleanedItems = items.filter((it) => it.cantidad_ingreso > 0);
      const remainingTotal = cleanedItems.reduce((s, it) => s + it.cantidad_ingreso, 0);

      if (remainingTotal <= 0) {
        cycle.items = items;
        cycle.status = "finalizado";
        cycle.fecha_salida = params.fecha;
        cycle.hora_salida = new Date().toTimeString().substring(0, 5);
        cycle.cantidad_salida_primera = (cycle.cantidad_salida_primera || 0) + primera;
        cycle.cantidad_merma = (cycle.cantidad_merma || 0) + merma;
        cycle.total_salida = (cycle.total_salida || 0) + total;
        cycle.supervisor = params.userName || cycle.supervisor;
        supabaseSync.pushChange(
          "horno_cycles",
          "update",
          {
            status: "finalizado",
            fecha_salida: cycle.fecha_salida,
            hora_salida: cycle.hora_salida,
            cantidad_salida_primera: cycle.cantidad_salida_primera,
            cantidad_merma: cycle.cantidad_merma,
            total_salida: cycle.total_salida,
          },
          cycle.id
        );
      } else {
        cycle.items = cleanedItems;
        cycle.brick_type_id = cleanedItems[0].brick_type_id;
        cycle.cantidad_ingreso = remainingTotal;
        cycle.cantidad_salida_primera = (cycle.cantidad_salida_primera || 0) + primera;
        cycle.cantidad_merma = (cycle.cantidad_merma || 0) + merma;
        supabaseSync.pushChange(
          "horno_cycles",
          "update",
          {
            brick_type_id: cycle.brick_type_id,
            items: cycle.items,
            cantidad_ingreso: cycle.cantidad_ingreso,
            cantidad_salida_primera: cycle.cantidad_salida_primera,
            cantidad_merma: cycle.cantidad_merma,
          },
          cycle.id
        );
      }
    }

    // Si fue un deshorne directo sin ciclo previo activo, registrar el ciclo finalizado en el historial
    if (!referenceId) {
      const nextFolioNum = 200 + this.hornoCycles.length + 1;
      const quemadorId =
        this.employees.find(
          (e) =>
            e.active &&
            (e.position.toLowerCase().includes("quemador") || e.position.toLowerCase().includes("horno"))
        )?.id ||
        this.employees[0]?.id ||
        "";

      const directCycle: HornoCycle = {
        id: genUUID(),
        folio: `HRN-${String(nextFolioNum).padStart(4, "0")}`,
        horno_number: params.hornoNumber,
        fecha_ingreso: params.fecha,
        hora_ingreso: new Date().toTimeString().substring(0, 5),
        fecha_salida: params.fecha,
        hora_salida: new Date().toTimeString().substring(0, 5),
        brick_type_id: params.brickTypeId,
        cantidad_ingreso: total,
        cantidad_salida_primera: primera,
        cantidad_salida_segunda: 0,
        cantidad_merma: merma,
        total_salida: total,
        rendimiento_pct: total > 0 ? Number(((primera / total) * 100).toFixed(1)) : 0,
        merma_pct: total > 0 ? Number(((merma / total) * 100).toFixed(1)) : 0,
        items: [
          {
            brick_type_id: params.brickTypeId,
            brick_name: brickName,
            cantidad_ingreso: total,
            cantidad_salida_primera: primera,
            cantidad_merma: merma,
          },
        ],
        quemador_id: quemadorId,
        combustible: "Gas Natural & Biomasa",
        temperatura_estimada: 950,
        status: "finalizado",
        supervisor: params.userName || undefined,
        created_at: new Date().toISOString(),
      };
      this.hornoCycles.unshift(directCycle);
      referenceId = directCycle.id;
      if (quemadorId) {
        supabaseSync.pushChange("horno_cycles", "insert", directCycle, directCycle.id);
      }
    }

    this.saveCachedList("erp_horno_cycles", this.hornoCycles);

    const timestamp = this.toHornoMovementTimestamp(params.fecha);
    if (primera > 0) {
      this.addInventoryMovement({
        brick_type_id: params.brickTypeId,
        movement_type: "traslado",
        quantity: primera,
        from_location: "horno",
        to_location: "bodega_terminado",
        reference_id: referenceId,
        reference_type: `horno_salida:${params.hornoNumber}`,
        created_by: params.userId,
        created_at: timestamp,
      });
    }
    if (merma > 0) {
      this.addInventoryMovement({
        brick_type_id: params.brickTypeId,
        movement_type: "salida",
        quantity: merma,
        from_location: "horno",
        reference_id: referenceId,
        reference_type: `horno_merma:${params.hornoNumber}`,
        created_by: params.userId,
        created_at: timestamp,
      });
    }

    this.syncHornoStockWithCycles();
    this.reconcileProductionOrders();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
    }

    AuditLogger.log({
      action: "UPDATE",
      severity: "high",
      module: "produccion_hornos",
      entity_id: referenceId,
      description: `Deshorne diario en ${params.hornoNumber} (${params.fecha}): ${primera.toLocaleString()} Primera + ${merma.toLocaleString()} Merma de ${brickName}`,
      details: {
        horno: params.hornoNumber,
        fecha: params.fecha,
        brick_type_id: params.brickTypeId,
        primera,
        merma,
        user: params.userName,
      },
    });

    return { success: true };
  }
}

// Global Singleton Instance
export const store = new MemoryStore();
