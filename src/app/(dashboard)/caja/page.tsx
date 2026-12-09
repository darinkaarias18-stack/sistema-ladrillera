"use client";

import { Header } from "@/components/layout/header";
import { store } from "@/lib/store";
import { supabaseSync } from "@/lib/supabase-sync";
import { canEditOrDelete } from "@/lib/role-validator";
import { getCurrentUserSession } from "@/actions/auth";
import { CashLedgerEntry, CashCategory, CashAccountType } from "@/types/database.types";
import { useEffect, useState, useMemo } from "react";
import {
  Wallet,
  Plus,
  TrendingUp,
  TrendingDown,
  Truck,
  Users,
  Receipt,
  Search,
  X,
  Calendar,
  Download,
  Eye,
  Ban,
  Landmark,
  Banknote,
  FileText,
  UserCheck,
  Sparkles,
  Wrench,
  ArrowLeft,
  Trash2,
  Pencil,
} from "lucide-react";

export type MovementGroupKey =
  | "todos"
  | "venta"
  | "compra_materiales"
  | "planilla_anticipos"
  | "otros_gastos";

type PeriodFilter = "este_mes" | "mes_anterior" | "ultimos_7" | "todo" | "rango";

interface CategoryMeta {
  group: Exclude<MovementGroupKey, "todos">;
  label: string;
  badgeLabel: string;
  badgeClass: string;
  rowBorderClass: string;
  dotColor: string;
  icon: typeof TrendingUp;
}

export function getMovementCategoryMeta(entry: CashLedgerEntry): CategoryMeta {
  const desc = (entry.description || "").toLowerCase();
  const cat = (entry.category || "").toLowerCase();
  const refType = (entry.reference_type || "").toLowerCase();

  // 1. VENTAS / INGRESOS (100% de los ingresos positivos)
  if (entry.amount >= 0 || cat === "venta" || refType === "sale") {
    return {
      group: "venta",
      label: cat === "venta" ? "Venta / Cobro" : "Ingreso Extra",
      badgeLabel: cat === "venta" ? "Venta" : "Ingreso",
      badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
      rowBorderClass: "border-l-4 border-l-emerald-500",
      dotColor: "bg-emerald-500",
      icon: TrendingUp,
    };
  }

  // 2. PLANILLA Y ANTICIPOS (agrupa salarios, liquidaciones y adelantos)
  if (
    cat === "planilla" ||
    cat === "anticipo" ||
    cat === "pago_diaristas" ||
    cat === "pago_ayudantes" ||
    refType === "payroll_details" ||
    refType === "employee_advances" ||
    desc.includes("planilla") ||
    desc.includes("salario") ||
    desc.includes("sueldo") ||
    desc.includes("quincena") ||
    desc.includes("liquidación") ||
    desc.includes("finiquito") ||
    desc.includes("anticipo") ||
    desc.includes("adelanto") ||
    desc.includes("vale")
  ) {
    const isDiaristas = cat === "pago_diaristas";
    const isAyudantes = cat === "pago_ayudantes";
    const isAdvance =
      cat === "anticipo" ||
      refType === "employee_advances" ||
      desc.includes("anticipo") ||
      desc.includes("adelanto");
    return {
      group: "planilla_anticipos",
      label: isDiaristas
        ? "Pago a Diaristas"
        : isAyudantes
        ? "Pago a Ayudantes"
        : isAdvance
        ? "Anticipo de Sueldo"
        : "Pago de Planilla",
      badgeLabel: isDiaristas
        ? "Diaristas"
        : isAyudantes
        ? "Ayudantes"
        : isAdvance
        ? "Anticipo"
        : "Planilla",
      badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-300",
      rowBorderClass: "border-l-4 border-l-indigo-500",
      dotColor: "bg-indigo-500",
      icon: Users,
    };
  }

  // 3. COMPRAS DE MATERIALES (leña, arcilla, diésel, insumos)
  if (
    cat === "compra_insumo" ||
    cat === "combustible" ||
    desc.includes("compra") ||
    desc.includes("leña") ||
    desc.includes("arcilla") ||
    desc.includes("diesel") ||
    desc.includes("diésel") ||
    desc.includes("combustible") ||
    desc.includes("gasolina") ||
    desc.includes("aditivo") ||
    desc.includes("tierra") ||
    desc.includes("arena")
  ) {
    return {
      group: "compra_materiales",
      label: cat === "combustible" ? "Combustible / Diésel" : "Compra de Materiales",
      badgeLabel: cat === "combustible" ? "Combustible" : "Compra Material",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
      rowBorderClass: "border-l-4 border-l-amber-500",
      dotColor: "bg-amber-500",
      icon: Truck,
    };
  }

  // 4. OTROS GASTOS OPERATIVOS (fletes, mantenimiento, servicios, varios)
  const label =
    cat === "flete"
      ? "Flete / Transporte"
      : cat === "mantenimiento"
      ? "Mantenimiento"
      : "Gasto Operativo";
  return {
    group: "otros_gastos",
    label,
    badgeLabel: label,
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    rowBorderClass: "border-l-4 border-l-rose-400",
    dotColor: "bg-rose-500",
    icon: cat === "mantenimiento" ? Wrench : Receipt,
  };
}

function resolveAccountType(entry: CashLedgerEntry): CashAccountType {
  if (entry.account_type === "banco" || entry.account_type === "efectivo") {
    return entry.account_type;
  }
  const desc = (entry.description || "").toLowerCase();
  if (
    desc.includes("transferencia") ||
    desc.includes("banco") ||
    desc.includes("qr") ||
    desc.includes("depósito") ||
    desc.includes("deposito")
  ) {
    return "banco";
  }
  return "efectivo";
}

function resolveOrigin(entry: CashLedgerEntry): { isAuto: boolean; label: string } {
  const ref = (entry.reference_type || "").toLowerCase();
  if (ref === "sale" || ref === "order" || ref === "order_delivery") {
    return { isAuto: true, label: "Auto · Pedidos/Ventas" };
  }
  if (ref === "payroll_details" || ref === "employee_advances" || ref === "employee_settlements") {
    return { isAuto: true, label: "Auto · Planilla/RRHH" };
  }
  return { isAuto: false, label: "Manual" };
}

function getBoliviaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/La_Paz" });
}

export default function CajaPage() {
  const [entries, setEntries] = useState<CashLedgerEntry[]>([]);
  const [runningBalance, setRunningBalance] = useState<number>(0);
  const [selectedGroup, setSelectedGroup] = useState<MovementGroupKey>("todos");
  const [selectedCategory, setSelectedCategory] = useState<"todos" | CashCategory>("todos");
  const [searchTerm, setSearchTerm] = useState("");

  // Filtro temporal
  const boliviaToday = getBoliviaToday();
  const [period, setPeriod] = useState<PeriodFilter>("este_mes");
  const [rangeStart, setRangeStart] = useState<string>(() => {
    const [y, m] = boliviaToday.split("-");
    return `${y}-${m}-01`;
  });
  const [rangeEnd, setRangeEnd] = useState<string>(boliviaToday);

  // Modales
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [detailEntry, setDetailEntry] = useState<
    (CashLedgerEntry & { saldo: number; meta: CategoryMeta }) | null
  >(null);

  // Formulario Registrar Movimiento
  const [date, setDate] = useState(boliviaToday);
  const [type, setType] = useState<"ingreso" | "egreso">("egreso");
  const [category, setCategory] = useState<CashCategory>("compra_insumo");
  const [accountType, setAccountType] = useState<CashAccountType>("efectivo");
  const [amount, setAmount] = useState<string>("500");
  const [receiptNumber, setReceiptNumber] = useState("");
  const [beneficiary, setBeneficiary] = useState("");
  const [description, setDescription] = useState("");

  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>("");
  const allowEdit = canEditOrDelete(currentUserRole);

  const loadData = () => {
    setEntries(store.getCashLedger());
    setRunningBalance(store.getCashRunningBalance());
  };

  useEffect(() => {
    getCurrentUserSession()
      .then((session) => setCurrentUserRole(session?.role || store.getCurrentRole()))
      .catch(() => setCurrentUserRole(store.getCurrentRole()));
    const handleRoleChanged = (e: Event) =>
      setCurrentUserRole((e as CustomEvent).detail || store.getCurrentRole());
    window.addEventListener("erp_role_changed", handleRoleChanged);
    return () => window.removeEventListener("erp_role_changed", handleRoleChanged);
  }, []);

  useEffect(() => {
    queueMicrotask(loadData);
    const events = ["erp_cash_updated", "erp_sales_updated", "erp_payroll_updated", "erp_sync_completed"];
    events.forEach((ev) => window.addEventListener(ev, loadData));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, loadData));
    };
  }, []);

  const handleTypeChange = (nextType: "ingreso" | "egreso") => {
    setType(nextType);
    if (nextType === "ingreso") {
      setCategory("venta");
    } else {
      setCategory("compra_insumo");
    }
  };

  const handleAddEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!description.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) return;

    const finalAmount = type === "ingreso" ? numericAmount : -numericAmount;
    if (editingEntryId) {
      if (!allowEdit) return;
      store.updateCashLedgerEntry(editingEntryId, {
        movement_date: date,
        description: description.trim(),
        amount: finalAmount,
        category,
        account_type: accountType,
        receipt_number: receiptNumber.trim() || undefined,
        beneficiary: beneficiary.trim() || undefined,
      });
      setEditingEntryId(null);
      setIsModalOpen(false);
      setDescription("");
      setReceiptNumber("");
      setBeneficiary("");
      setAmount("500");
      loadData();
      return;
    }
    store.addCashLedgerEntry({
      movement_date: date,
      description: description.trim(),
      amount: finalAmount,
      category,
      account_type: accountType,
      receipt_number: receiptNumber.trim() || undefined,
      beneficiary: beneficiary.trim() || undefined,
    });

    setIsModalOpen(false);
    setDescription("");
    setReceiptNumber("");
    setBeneficiary("");
    setAmount("500");
    loadData();
  };

  const handleEditEntry = (entry: CashLedgerEntry) => {
    if (!allowEdit) return;
    setEditingEntryId(entry.id);
    setType(entry.amount >= 0 ? "ingreso" : "egreso");
    setCategory(entry.category);
    setAccountType(resolveAccountType(entry));
    setDate(entry.movement_date);
    setAmount(String(Math.abs(entry.amount)));
    setReceiptNumber(entry.receipt_number || "");
    setBeneficiary(entry.beneficiary || "");
    setDescription(entry.description || "");
    setIsModalOpen(true);
  };

  const handleVoidEntry = async (entry: CashLedgerEntry) => {
    const confirmed = window.confirm(
      `¿Anular el movimiento "${entry.description}" por Bs. ${Math.abs(entry.amount).toLocaleString("es-BO", { minimumFractionDigits: 2 })}?\n\nEsta acción actualizará el saldo y quedará registrada en el log de auditoría.`
    );
    if (!confirmed) return;
    const res = await supabaseSync.pushChangeDetailed("cash_ledger", "delete", undefined, entry.id);
    if (!res.success) {
      window.alert(`No se pudo anular el movimiento en Supabase:\n\n${res.error || "Error desconocido"}`);
      return;
    }
    store.voidCashLedgerEntry(entry.id, true);
    if (detailEntry?.id === entry.id) setDetailEntry(null);
    loadData();
  };

  // 1. Saldo acumulado cronológico (ASC) sobre TODO el historial para que el saldo por fila sea exacto
  const entriesWithBalanceDesc = useMemo(() => {
    // Los registros de "saldo anterior" son el saldo de apertura: siempre van primero
    const isOpening = (e: CashLedgerEntry) =>
      (e.description || "").trim().toLowerCase().startsWith("saldo ant");
    const openingEntry = entries.find(isOpening);
    const effectiveEntries = openingEntry
      ? entries.filter((e) => isOpening(e) || e.movement_date >= openingEntry.movement_date)
      : entries;
    const asc = [...effectiveEntries].sort((a, b) => {
      const openingCompare = Number(isOpening(b)) - Number(isOpening(a));
      if (openingCompare !== 0) return openingCompare;
      const dateCompare = a.movement_date.localeCompare(b.movement_date);
      if (dateCompare !== 0) return dateCompare;
      return (a.created_at || "").localeCompare(b.created_at || "");
    });

    const withSaldo = asc.reduce<(CashLedgerEntry & { saldo: number; meta: CategoryMeta })[]>(
      (acc, item) => {
        const prevSaldo = acc.length > 0 ? acc[acc.length - 1].saldo : 0;
        acc.push({
          ...item,
          saldo: prevSaldo + item.amount,
          meta: getMovementCategoryMeta(item),
        });
        return acc;
      },
      []
    );

    // Ordenar DESC (más reciente al más antiguo) para visualización en tabla
    return withSaldo.reverse();
  }, [entries]);

  // 3. Rango de fechas efectivo según el filtro de periodo
  const activeDateBounds = useMemo(() => {
    const [yearStr, monthStr] = boliviaToday.split("-");
    const year = Number(yearStr);
    const month = Number(monthStr);

    if (period === "este_mes") {
      const start = `${yearStr}-${monthStr}-01`;
      return { start, end: boliviaToday, label: "Este Mes" };
    }
    if (period === "mes_anterior") {
      const prevDate = new Date(year, month - 2, 1);
      const py = prevDate.getFullYear();
      const pm = String(prevDate.getMonth() + 1).padStart(2, "0");
      const lastDay = new Date(py, prevDate.getMonth() + 1, 0).getDate();
      return {
        start: `${py}-${pm}-01`,
        end: `${py}-${pm}-${String(lastDay).padStart(2, "0")}`,
        label: "Mes Anterior",
      };
    }
    if (period === "ultimos_7") {
      const d = new Date(`${boliviaToday}T12:00:00`);
      d.setDate(d.getDate() - 6);
      const start = d.toISOString().split("T")[0];
      return { start, end: boliviaToday, label: "Últimos 7 días" };
    }
    if (period === "rango") {
      return { start: rangeStart, end: rangeEnd, label: "Rango personalizado" };
    }
    return { start: "", end: "", label: "Todo el historial" };
  }, [period, boliviaToday, rangeStart, rangeEnd]);

  // 4. Movimientos filtrados por periodo (base para KPIs y tabla)
  const periodEntries = useMemo(() => {
    if (period === "todo") return entriesWithBalanceDesc;
    return entriesWithBalanceDesc.filter((item) => {
      if (activeDateBounds.start && item.movement_date < activeDateBounds.start) return false;
      if (activeDateBounds.end && item.movement_date > activeDateBounds.end) return false;
      return true;
    });
  }, [entriesWithBalanceDesc, period, activeDateBounds]);

  // 5. KPIs matemáticos exactos del periodo (cubren el 100% de los movimientos)
  const periodMetrics = useMemo(() => {
    let ventasTotal = 0;
    let ventasCount = 0;
    let comprasTotal = 0;
    let comprasCount = 0;
    let planillaTotal = 0;
    let planillaCount = 0;
    let otrosTotal = 0;
    let otrosCount = 0;

    periodEntries.forEach((item) => {
      if (item.meta.group === "venta") {
        ventasTotal += item.amount;
        ventasCount++;
      } else if (item.meta.group === "compra_materiales") {
        comprasTotal += Math.abs(item.amount);
        comprasCount++;
      } else if (item.meta.group === "planilla_anticipos") {
        planillaTotal += Math.abs(item.amount);
        planillaCount++;
      } else {
        otrosTotal += Math.abs(item.amount);
        otrosCount++;
      }
    });

    const totalIngresos = ventasTotal;
    const totalEgresos = comprasTotal + planillaTotal + otrosTotal;
    const balanceNeto = totalIngresos - totalEgresos;

    return {
      ventas: { total: ventasTotal, count: ventasCount },
      compras: { total: comprasTotal, count: comprasCount },
      planilla: { total: planillaTotal, count: planillaCount },
      otros: { total: otrosTotal, count: otrosCount },
      flow: {
        ingresos: totalIngresos,
        egresos: totalEgresos,
        neto: balanceNeto,
      },
    };
  }, [periodEntries]);

  // 6. Filtrado final de tabla por KPI, categoría y búsqueda
  const filteredEntries = useMemo(() => {
    return periodEntries.filter((item) => {
      if (selectedGroup !== "todos" && item.meta.group !== selectedGroup) {
        return false;
      }
      if (selectedCategory !== "todos" && item.category !== selectedCategory) {
        return false;
      }
      if (searchTerm.trim() !== "") {
        const q = searchTerm.toLowerCase();
        const folio = (item.reference_id || item.id).toLowerCase();
        const desc = item.description.toLowerCase();
        const catLabel = item.meta.label.toLowerCase();
        const receipt = (item.receipt_number || "").toLowerCase();
        const ben = (item.beneficiary || "").toLowerCase();
        return (
          folio.includes(q) ||
          desc.includes(q) ||
          catLabel.includes(q) ||
          receipt.includes(q) ||
          ben.includes(q)
        );
      }
      return true;
    });
  }, [periodEntries, selectedGroup, selectedCategory, searchTerm]);

  // Desglose de cuentas sobre los movimientos filtrados (Efectivo en Planta vs Bancos / Transferencias)
  const globalAccounts = useMemo(() => {
    let efectivo = 0;
    let banco = 0;
    filteredEntries.forEach((item) => {
      const rawAccount = (item.account_type || "").toLowerCase();
      const isBanco =
        rawAccount.includes("banco") ||
        rawAccount.includes("qr") ||
        rawAccount.includes("transferencia") ||
        (!rawAccount.includes("efectivo") && resolveAccountType(item) === "banco");

      if (isBanco) banco += item.amount;
      else efectivo += item.amount;
    });
    return { efectivo, banco, total: efectivo + banco };
  }, [filteredEntries]);

  // Exportar Excel / CSV
  const handleExportCSV = () => {
    const headers = [
      "Fecha",
      "Folio",
      "Descripción",
      "Categoría",
      "Cuenta",
      "Origen",
      "N° Recibo/Factura",
      "Beneficiario",
      "Ingreso (Bs.)",
      "Egreso (Bs.)",
      "Saldo Acumulado (Bs.)",
    ];
    const escapeCsv = (val: string | number) => {
      const str = String(val ?? "").replace(/"/g, '""');
      return `"${str}"`;
    };

    const rows = filteredEntries.map((item) => {
      const accountLabel = resolveAccountType(item) === "banco" ? "Banco / QR" : "Efectivo";
      const originLabel = resolveOrigin(item).label;
      const ingreso = item.amount >= 0 ? item.amount.toFixed(2) : "0.00";
      const egreso = item.amount < 0 ? Math.abs(item.amount).toFixed(2) : "0.00";
      return [
        item.movement_date,
        `#${(item.reference_id || item.id).slice(-6).toUpperCase()}`,
        item.description,
        item.meta.label,
        accountLabel,
        originLabel,
        item.receipt_number || "",
        item.beneficiary || "",
        ingreso,
        egreso,
        item.saldo.toFixed(2),
      ]
        .map(escapeCsv)
        .join(",");
    });

    const csvContent = "\uFEFF" + [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `libro-caja-${boliviaToday}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <Header
        title={
          isModalOpen
            ? type === "ingreso"
              ? "Registrar Ingreso (+) · Libro de Caja"
              : "Registrar Egreso (-) · Libro de Caja"
            : "Libro de Compra y Venta"
        }
      />

      {isModalOpen ? (
        <div className="p-6 space-y-6 w-full max-w-6xl mx-auto animate-in fade-in duration-150">
          {/* Barra superior de regreso y contexto */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
            <button
              type="button"
              onClick={() => { setIsModalOpen(false); setEditingEntryId(null); }}
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 px-3.5 py-2 rounded-lg transition w-fit"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver al Libro de Caja</span>
            </button>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                <Banknote className="w-3.5 h-3.5" />
                Efectivo en Planta: Bs.{" "}
                {globalAccounts.efectivo.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 font-semibold">
                <Landmark className="w-3.5 h-3.5" />
                Bancos / Transferencias: Bs.{" "}
                {globalAccounts.banco.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Contenedor principal a pantalla completa dentro del área de trabajo */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div
              className={`px-6 py-5 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                type === "ingreso"
                  ? "bg-emerald-50 border-emerald-200"
                  : "bg-rose-50 border-rose-200"
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    type === "ingreso" ? "bg-emerald-600 text-white" : "bg-rose-600 text-white"
                  }`}
                >
                  {type === "ingreso" ? (
                    <TrendingUp className="w-5 h-5" />
                  ) : (
                    <TrendingDown className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h2 className="font-bold text-slate-900 text-base">
                    {type === "ingreso" ? "Nuevo Ingreso a Caja (+)" : "Nuevo Egreso / Gasto (-)"}
                  </h2>
                  <p className="text-xs text-slate-600">
                    Impactará el saldo de{" "}
                    <span className="font-semibold">
                      {accountType === "banco" ? "Bancos / Transferencias" : "Efectivo en Planta"}
                    </span>
                  </p>
                </div>
              </div>

              {/* Selector Ingreso / Egreso */}
              <div className="grid grid-cols-2 gap-2.5 sm:w-72">
                <button
                  type="button"
                  onClick={() => handleTypeChange("ingreso")}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                    type === "ingreso"
                      ? "bg-emerald-600 text-white border-emerald-600 shadow-xs"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-emerald-50"
                  }`}
                >
                  <TrendingUp className="w-4 h-4" />
                  <span>Ingreso (+)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleTypeChange("egreso")}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                    type === "egreso"
                      ? "bg-rose-600 text-white border-rose-600 shadow-xs"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-rose-50"
                  }`}
                >
                  <TrendingDown className="w-4 h-4" />
                  <span>Egreso (-)</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleAddEntry} className="p-6 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Monto (Bs.) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono font-bold focus:ring-2 focus:ring-orange-500 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Cuenta afectada *
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as CashAccountType)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                  >
                    <option value="efectivo">Efectivo en Planta</option>
                    <option value="banco">Banco / Transferencia</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Categoría *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as CashCategory)}
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                  >
                    {type === "ingreso" ? (
                      <>
                        <option value="venta">Venta / Cobro</option>
                        <option value="otro">Ingreso Extra</option>
                      </>
                    ) : (
                      <>
                        <option value="compra_insumo">Compra Material (Leña, Arcilla, Insumos)</option>
                        <option value="combustible">Combustible / Diésel</option>
                        <option value="flete">Flete / Transporte</option>
                        <option value="mantenimiento">Mantenimiento</option>
                        <option value="pago_diaristas">Pago a Diaristas</option>
                        <option value="pago_ayudantes">Pago a Ayudantes</option>
                        <option value="otro">Gasto Operativo</option>
                      </>
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    N° de Recibo / Factura
                  </label>
                  <input
                    type="text"
                    value={receiptNumber}
                    onChange={(e) => setReceiptNumber(e.target.value)}
                    placeholder="Ej: FAC-00124 / REC-88"
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm font-mono focus:ring-2 focus:ring-orange-500 bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {type === "ingreso" ? "Cliente / Pagador" : "Proveedor / Beneficiario"}
                  </label>
                  <input
                    type="text"
                    value={beneficiary}
                    onChange={(e) => setBeneficiary(e.target.value)}
                    placeholder={
                      type === "ingreso" ? "Ej: Constructora Norte" : "Ej: Estación de Servicio"
                    }
                    className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Descripción / Concepto *
                </label>
                <input
                  type="text"
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ej: Compra de 15 m3 de leña seca para Horno 1"
                  className="w-full px-3.5 py-2.5 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => { setIsModalOpen(false); setEditingEntryId(null); }}
                  className="px-5 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className={`px-6 py-2.5 text-xs font-bold text-white rounded-xl shadow-sm transition ${
                    type === "ingreso"
                      ? "bg-emerald-600 hover:bg-emerald-500"
                      : "bg-rose-600 hover:bg-rose-500"
                  }`}
                >
                  {type === "ingreso" ? "Guardar Ingreso" : "Guardar Egreso"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : (
        <div className="p-3 sm:p-4 space-y-5 w-full">
        {/* 1. Barra de Control Superior: Filtro Temporal y Exportación */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider mr-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-orange-600" />
              Periodo:
            </span>
            {(
              [
                { id: "este_mes", label: "Este Mes" },
                { id: "mes_anterior", label: "Mes Anterior" },
                { id: "ultimos_7", label: "Últimos 7 días" },
                { id: "todo", label: "Todo el historial" },
                { id: "rango", label: "Rango de fechas" },
              ] as { id: PeriodFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  period === opt.id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {opt.label}
              </button>
            ))}

            {period === "rango" && (
              <div className="flex items-center gap-2 ml-1 bg-slate-50 px-2.5 py-1 rounded-lg border border-slate-200">
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => setRangeStart(e.target.value)}
                  className="text-xs bg-transparent text-slate-700 font-medium focus:outline-none"
                />
                <span className="text-slate-400 text-xs">→</span>
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => setRangeEnd(e.target.value)}
                  className="text-xs bg-transparent text-slate-700 font-medium focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel / CSV</span>
            </button>
          </div>
        </div>

        {/* 2. Banner Principal de Caja y Flujo del Periodo */}
        <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-orange-950 text-white p-6 rounded-2xl shadow-lg flex flex-col lg:flex-row lg:items-center justify-between gap-6 border border-slate-700/50">
          <div className="space-y-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="text-xs uppercase tracking-wider text-orange-400 font-bold">
                  Saldo Disponible Total (Caja General)
                </span>
              </div>
              <h2 className="text-3xl sm:text-4xl font-extrabold mt-1 tracking-tight font-mono">
                Bs. {globalAccounts.total.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 font-semibold">
                <Banknote className="w-3.5 h-3.5" />
                Efectivo en Planta: Bs.{" "}
                {globalAccounts.efectivo.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/25 font-semibold">
                <Landmark className="w-3.5 h-3.5" />
                Bancos / Transferencias: Bs.{" "}
                {globalAccounts.banco.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* Mini resumen del flujo del periodo + Botón Registrar */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-xs space-y-1.5 min-w-[240px]">
              <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                Flujo · {activeDateBounds.label}
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-emerald-300">Ingresos del periodo:</span>
                <span className="font-mono font-bold text-emerald-300">
                  +Bs. {periodMetrics.flow.ingresos.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-rose-300">Egresos del periodo:</span>
                <span className="font-mono font-bold text-rose-300">
                  -Bs. {periodMetrics.flow.egresos.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="pt-1.5 border-t border-white/10 flex items-center justify-between gap-4">
                <span className="text-slate-200 font-semibold">Balance Neto:</span>
                <span
                  className={`font-mono font-extrabold ${
                    periodMetrics.flow.neto >= 0 ? "text-emerald-300" : "text-rose-300"
                  }`}
                >
                  {periodMetrics.flow.neto >= 0 ? "+" : "-"}Bs.{" "}
                  {Math.abs(periodMetrics.flow.neto).toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => { setEditingEntryId(null); setIsModalOpen(true); }}
              className="flex items-center justify-center space-x-2 bg-gradient-to-r from-orange-600 to-amber-600 hover:from-orange-500 hover:to-amber-500 text-white px-5 py-3.5 rounded-xl font-bold text-sm shadow-md transition-all hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Registrar Movimiento</span>
            </button>
          </div>
        </div>

        {/* 4 Tarjetas KPI Exactas (100% de los movimientos del periodo) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* KPI 1: Ventas / Ingresos */}
          <button
            type="button"
            onClick={() => setSelectedGroup(selectedGroup === "venta" ? "todos" : "venta")}
            className={`text-left p-4 rounded-xl border transition-all shadow-xs ${
              selectedGroup === "venta"
                ? "bg-emerald-50/90 border-emerald-500 ring-2 ring-emerald-500/30"
                : "bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Ventas / Ingresos
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-100 flex items-center justify-center text-emerald-700">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold text-emerald-950 mt-2 font-mono">
              +Bs. {periodMetrics.ventas.total.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-emerald-700/80 mt-1 flex items-center justify-between">
              <span>{periodMetrics.ventas.count} ingresos en el periodo</span>
              <span className="font-semibold text-[10px] uppercase">Ingreso</span>
            </p>
          </button>

          {/* KPI 2: Compras de Materiales */}
          <button
            type="button"
            onClick={() =>
              setSelectedGroup(selectedGroup === "compra_materiales" ? "todos" : "compra_materiales")
            }
            className={`text-left p-4 rounded-xl border transition-all shadow-xs ${
              selectedGroup === "compra_materiales"
                ? "bg-amber-50/90 border-amber-500 ring-2 ring-amber-500/30"
                : "bg-white border-slate-200 hover:border-amber-300 hover:bg-amber-50/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                Compras Materiales
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-100 flex items-center justify-center text-amber-800">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold text-amber-950 mt-2 font-mono">
              -Bs. {periodMetrics.compras.total.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-amber-800/80 mt-1 flex items-center justify-between">
              <span>{periodMetrics.compras.count} compras (Leña, arcilla, diésel)</span>
              <span className="font-semibold text-[10px] uppercase">Egreso</span>
            </p>
          </button>

          {/* KPI 3: Planilla y Anticipos */}
          <button
            type="button"
            onClick={() =>
              setSelectedGroup(selectedGroup === "planilla_anticipos" ? "todos" : "planilla_anticipos")
            }
            className={`text-left p-4 rounded-xl border transition-all shadow-xs ${
              selectedGroup === "planilla_anticipos"
                ? "bg-indigo-50/90 border-indigo-500 ring-2 ring-indigo-500/30"
                : "bg-white border-slate-200 hover:border-indigo-300 hover:bg-indigo-50/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                Planilla y Anticipos
              </span>
              <div className="w-8 h-8 rounded-lg bg-indigo-100 flex items-center justify-center text-indigo-800">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold text-indigo-950 mt-2 font-mono">
              -Bs. {periodMetrics.planilla.total.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-indigo-800/80 mt-1 flex items-center justify-between">
              <span>{periodMetrics.planilla.count} salarios y adelantos</span>
              <span className="font-semibold text-[10px] uppercase">Egreso</span>
            </p>
          </button>

          {/* KPI 4: Otros Gastos Operativos */}
          <button
            type="button"
            onClick={() => setSelectedGroup(selectedGroup === "otros_gastos" ? "todos" : "otros_gastos")}
            className={`text-left p-4 rounded-xl border transition-all shadow-xs ${
              selectedGroup === "otros_gastos"
                ? "bg-rose-50/90 border-rose-500 ring-2 ring-rose-500/30"
                : "bg-white border-slate-200 hover:border-rose-300 hover:bg-rose-50/30"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-900 flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                Otros Gastos Operativos
              </span>
              <div className="w-8 h-8 rounded-lg bg-rose-100 flex items-center justify-center text-rose-700">
                <Receipt className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold text-rose-950 mt-2 font-mono">
              -Bs. {periodMetrics.otros.total.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-rose-800/80 mt-1 flex items-center justify-between">
              <span>{periodMetrics.otros.count} fletes, mant. y servicios</span>
              <span className="font-semibold text-[10px] uppercase">Egreso</span>
            </p>
          </button>
        </div>

        {/* 3. Tabla Moderna de Movimientos (Ordenada DESC) */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
            <div className="flex items-center gap-2 flex-wrap">
              <Wallet className="w-4 h-4 text-orange-600" />
              <h3 className="font-bold text-sm text-slate-800">
                Movimientos ({filteredEntries.length})
              </h3>
              {(selectedGroup !== "todos" || selectedCategory !== "todos") && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedGroup("todos");
                    setSelectedCategory("todos");
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-800"
                >
                  <span>Limpiar filtros</span>
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as "todos" | CashCategory)}
                aria-label="Filtrar por categoría"
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 bg-white focus:ring-2 focus:ring-orange-500 focus:outline-none"
              >
                <option value="todos">Todas las Categorías</option>
                <option value="venta">Venta / Cobro</option>
                <option value="compra_insumo">Compra Material</option>
                <option value="combustible">Combustible / Diésel</option>
                <option value="planilla">Pago de Planilla</option>
                <option value="anticipo">Anticipo de Sueldo</option>
                <option value="pago_diaristas">Pago a Diaristas</option>
                <option value="pago_ayudantes">Pago a Ayudantes</option>
                <option value="flete">Flete / Transporte</option>
                <option value="mantenimiento">Mantenimiento</option>
                <option value="otro">Otro / Gasto Operativo</option>
              </select>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar descripción, folio, recibo, beneficiario..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 bg-white"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="p-3.5">Fecha & Folio</th>
                  <th className="p-3.5">Descripción & Beneficiario</th>
                  <th className="p-3.5">Categoría</th>
                  <th className="p-3.5">Cuenta & Origen</th>
                  <th className="p-3.5 text-right">Monto</th>
                  <th className="p-3.5 text-right">Saldo</th>
                  <th className="p-3.5 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-400">
                      <p className="font-medium text-slate-600">
                        No hay movimientos en el periodo seleccionado.
                      </p>
                      {period !== "todo" && entries.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setPeriod("todo")}
                          className="mt-2 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800"
                        >
                          Ver Todo el historial ({entries.length})
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredEntries.map((item) => {
                    const account = resolveAccountType(item);
                    const origin = resolveOrigin(item);
                    const isPositive = item.amount >= 0;

                    return (
                      <tr
                        key={item.id}
                        className={`hover:bg-slate-50/90 transition-colors ${item.meta.rowBorderClass}`}
                      >
                        <td className="p-3.5 align-top whitespace-nowrap">
                          <div className="font-semibold text-slate-800">
                            {new Date(`${item.movement_date}T12:00:00`).toLocaleDateString("es-BO")}
                          </div>
                          <div className="font-mono text-[10px] text-slate-400 mt-0.5">
                            #{(item.reference_id || item.id).slice(-6).toUpperCase()}
                          </div>
                        </td>

                        <td className="p-3.5 align-top max-w-[280px]">
                          <div className="font-semibold text-slate-900">{item.description}</div>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-500">
                            {item.beneficiary && (
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="w-3 h-3 text-slate-400" />
                                {item.beneficiary}
                              </span>
                            )}
                            {item.receipt_number && (
                              <span className="inline-flex items-center gap-1 font-mono bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 text-slate-700">
                                <FileText className="w-3 h-3" />
                                {item.receipt_number}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="p-3.5 align-top">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${item.meta.badgeClass}`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${item.meta.dotColor}`}></span>
                            <span>{item.meta.badgeLabel}</span>
                          </span>
                        </td>

                        <td className="p-3.5 align-top space-y-1">
                          <div>
                            {account === "banco" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                                <Landmark className="w-3 h-3" />
                                <span>Banco / QR</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                <Banknote className="w-3 h-3" />
                                <span>Efectivo</span>
                              </span>
                            )}
                          </div>
                          <div>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                origin.isAuto
                                  ? "bg-slate-100 text-slate-600"
                                  : "bg-orange-50 text-orange-700"
                              }`}
                            >
                              {origin.isAuto && <Sparkles className="w-2.5 h-2.5" />}
                              <span>{origin.label}</span>
                            </span>
                          </div>
                        </td>

                        <td className="p-3.5 align-top text-right font-mono font-bold whitespace-nowrap">
                          <span className={isPositive ? "text-emerald-700" : "text-rose-700"}>
                            {isPositive ? "+" : "-"}Bs.{" "}
                            {Math.abs(item.amount).toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                          </span>
                        </td>

                        <td className="p-3.5 align-top text-right font-mono font-semibold text-slate-700 whitespace-nowrap">
                          Bs. {item.saldo.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </td>

                        <td className="p-3.5 align-top text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailEntry(item)}
                              title="Ver Detalle / Comprobante"
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {allowEdit && (
                              <button
                                type="button"
                                onClick={() => handleEditEntry(item)}
                                title="Editar Movimiento"
                                className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleVoidEntry(item)}
                              title="Eliminar Movimiento"
                              className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      )}

      {/* Modal Ver Detalle / Comprobante */}
      {detailEntry && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Detalle de Movimiento</h3>
                <p className="font-mono text-[11px] text-slate-500">
                  Folio #{(detailEntry.reference_id || detailEntry.id).slice(-6).toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <span className="font-semibold text-slate-600">Monto del Movimiento</span>
                <span
                  className={`text-lg font-mono font-black ${
                    detailEntry.amount >= 0 ? "text-emerald-700" : "text-rose-700"
                  }`}
                >
                  {detailEntry.amount >= 0 ? "+" : "-"}Bs.{" "}
                  {Math.abs(detailEntry.amount).toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="text-slate-400 block">Fecha</span>
                  <span className="font-semibold text-slate-800">
                    {new Date(`${detailEntry.movement_date}T12:00:00`).toLocaleDateString("es-BO")}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Categoría</span>
                  <span className="font-semibold text-slate-800">{detailEntry.meta.label}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Cuenta</span>
                  <span className="font-semibold text-slate-800">
                    {resolveAccountType(detailEntry) === "banco"
                      ? "Banco / Transferencia"
                      : "Efectivo en Planta"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block">Origen</span>
                  <span className="font-semibold text-slate-800">{resolveOrigin(detailEntry).label}</span>
                </div>
                {detailEntry.receipt_number && (
                  <div>
                    <span className="text-slate-400 block">N° Recibo / Factura</span>
                    <span className="font-mono font-semibold text-slate-800">
                      {detailEntry.receipt_number}
                    </span>
                  </div>
                )}
                {detailEntry.beneficiary && (
                  <div>
                    <span className="text-slate-400 block">Beneficiario / Cliente</span>
                    <span className="font-semibold text-slate-800">{detailEntry.beneficiary}</span>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100">
                <span className="text-slate-400 block">Descripción</span>
                <p className="font-medium text-slate-800 mt-0.5">{detailEntry.description}</p>
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-slate-600">
                <span>Saldo acumulado tras movimiento:</span>
                <span className="font-mono font-bold text-slate-900">
                  Bs. {detailEntry.saldo.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-between items-center">
              <button
                type="button"
                onClick={() => handleVoidEntry(detailEntry)}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 flex items-center gap-1.5"
              >
                <Ban className="w-3.5 h-3.5" />
                <span>Anular Movimiento</span>
              </button>
              <button
                type="button"
                onClick={() => setDetailEntry(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-slate-900 text-white hover:bg-slate-800"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
