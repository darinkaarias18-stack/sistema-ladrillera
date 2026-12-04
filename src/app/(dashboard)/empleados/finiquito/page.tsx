"use client";

import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { store } from "@/lib/store";
import { Employee, SettlementReason, EmployeeSettlement } from "@/types/database.types";
import { useState, useEffect, useMemo } from "react";
import {
  differenceInMonths,
  parseISO,
  differenceInYears,
  differenceInDays,
  addYears,
  addMonths,
} from "date-fns";
import { getTodayDateString } from "@/lib/dates";
import {
  Calculator,
  Save,
  AlertCircle,
  FileText,
  Printer,
  X,
  CheckCircle2,
  Landmark,
  Search,
  UserCheck,
} from "lucide-react";

interface MtepsBreakdown {
  empName: string;
  empDocumentId: string;
  empPosition: string;
  hireDate: string;
  retirementDate: string;
  timeString: string;
  reasonLabel: string;
  month1: number;
  month2: number;
  month3: number;
  promedioIndemnizable: number;
  desahucioPay: number;
  indemnizacion: number;
  christmasBonus: number;
  vacationDays: number;
  vacationPay: number;
  accruedDays: number;
  accruedSalaryPay: number;
  totalBeneficios: number;
  pendingAdvances: number;
  otherDeductions: number;
  totalDeducciones: number;
  liquidoPagable: number;
  liquidoLiteral: string;
  userNotes?: string;
}

const REASON_LABELS: Record<SettlementReason, string> = {
  renuncia: "Retiro Voluntario",
  despido: "Despido Intempestivo",
  fin_contrato: "Conclusión de Contrato",
  otro: "Otro Motivo",
};

function numeroALetrasEntero(num: number): string {
  const n = Math.floor(Math.abs(num));
  if (n === 0) return "CERO";

  const unidades = [
    "",
    "UN",
    "DOS",
    "TRES",
    "CUATRO",
    "CINCO",
    "SEIS",
    "SIETE",
    "OCHO",
    "NUEVE",
  ];
  const especiales = [
    "DIEZ",
    "ONCE",
    "DOCE",
    "TRECE",
    "CATORCE",
    "QUINCE",
    "DIECISÉIS",
    "DIECISIETE",
    "DIECIOCHO",
    "DIECINUEVE",
  ];
  const decenas = [
    "",
    "",
    "VEINTE",
    "TREINTA",
    "CUARENTA",
    "CINCUENTA",
    "SESENTA",
    "SETENTA",
    "OCHENTA",
    "NOVENTA",
  ];
  const centenas = [
    "",
    "CIENTO",
    "DOSCIENTOS",
    "TRESCIENTOS",
    "CUATROCIENTOS",
    "QUINIENTOS",
    "SEISCIENTOS",
    "SETECIENTOS",
    "OCHOCIENTOS",
    "NOVECIENTOS",
  ];

  const convertGroup = (val: number): string => {
    if (val === 0) return "";
    if (val === 100) return "CIEN";
    let res = "";
    const c = Math.floor(val / 100);
    const rest = val % 100;
    if (c > 0) res += centenas[c] + " ";
    if (rest >= 10 && rest <= 19) {
      res += especiales[rest - 10];
    } else if (rest >= 21 && rest <= 29) {
      res += "VEINTI" + unidades[rest - 20];
    } else {
      const d = Math.floor(rest / 10);
      const u = rest % 10;
      if (d > 0) {
        res += decenas[d];
        if (u > 0) res += " Y ";
      }
      if (u > 0) res += unidades[u];
    }
    return res.trim();
  };

  const millions = Math.floor(n / 1000000);
  const thousands = Math.floor((n % 1000000) / 1000);
  const hundreds = n % 1000;

  let out = "";
  if (millions > 0) {
    out += millions === 1 ? "UN MILLÓN " : `${convertGroup(millions)} MILLONES `;
  }
  if (thousands > 0) {
    out += thousands === 1 ? "MIL " : `${convertGroup(thousands)} MIL `;
  }
  if (hundreds > 0) {
    out += convertGroup(hundreds);
  }
  return out.trim();
}

function numeroALetrasBolivianos(amount: number): string {
  const safe = Math.max(0, Number(amount) || 0);
  const entero = Math.floor(safe);
  const centavos = Math.round((safe - entero) * 100);
  const centStr = String(centavos).padStart(2, "0");
  return `${numeroALetrasEntero(entero)} ${centStr}/100 BOLIVIANOS`;
}

const MTEPS_MARKER = "MTEPS_DATA:";

function parseMtepsFromNotes(notes?: string): MtepsBreakdown | null {
  if (!notes) return null;
  const idx = notes.indexOf(MTEPS_MARKER);
  if (idx === -1) return null;
  try {
    const jsonStr = notes.slice(idx + MTEPS_MARKER.length).trim();
    return JSON.parse(jsonStr) as MtepsBreakdown;
  } catch {
    return null;
  }
}

function normalizeCi(val: string): string {
  return val
    .toLowerCase()
    .replace(/^ci[-\s]*/i, "")
    .replace(/[\s-]+/g, "")
    .trim();
}

export default function FiniquitoPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [allEmployees, setAllEmployees] = useState<Employee[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState<string>("");
  const [ciSearch, setCiSearch] = useState<string>("");
  const [ciError, setCiError] = useState<string | null>(null);
  const [retirementDate, setRetirementDate] = useState<string>(getTodayDateString());
  const [reason] = useState<SettlementReason>("fin_contrato");

  // Base salarial últimos 3 meses (editable)
  const [month1, setMonth1] = useState<number>(0);
  const [month2, setMonth2] = useState<number>(0);
  const [month3, setMonth3] = useState<number>(0);
  const [monthLabels, setMonthLabels] = useState<[string, string, string]>([
    "Mes 1",
    "Mes 2",
    "Mes 3",
  ]);

  // Días editables de vacaciones y sueldos devengados
  const [vacationDays, setVacationDays] = useState<number>(0);
  const [accruedDays, setAccruedDays] = useState<number>(0);

  // Deducciones
  const [pendingAdvances, setPendingAdvances] = useState<number>(0);
  const [advancesCount, setAdvancesCount] = useState<number>(0);
  const [otherDeductions, setOtherDeductions] = useState<number>(0);
  const [notes, setNotes] = useState<string>("");

  const [settlements, setSettlements] = useState<EmployeeSettlement[]>([]);
  const [activePrintData, setActivePrintData] = useState<MtepsBreakdown | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const loadInitial = () => {
    const allEmps = store.getEmployees();
    setAllEmployees(allEmps);
    setEmployees(allEmps.filter((e) => e.active));
    setSettlements(store.getSettlements());
  };

  useEffect(() => {
    queueMicrotask(() => {
      loadInitial();
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        const empParam = params.get("emp");
        if (empParam) {
          handleSelectEmployee(empParam);
        }
      }
    });
  }, []);

  const selectedEmployee = useMemo(
    () => employees.find((e) => e.id === selectedEmpId),
    [employees, selectedEmpId]
  );

  const handleSelectEmployee = (empId: string) => {
    setSelectedEmpId(empId);
    setSavedBanner(null);
    setCiError(null);
    if (!empId) {
      setCiSearch("");
      return;
    }

    const emp = store.getEmployees().find((e) => e.id === empId);
    if (!emp) return;

    setCiSearch(emp.document_id || "");

    // 1. Jalar últimos 3 meses desde /planillas
    const last3 = store.getEmployeeLast3MonthsPayroll(empId);
    setMonth1(last3[0]?.amount || 0);
    setMonth2(last3[1]?.amount || 0);
    setMonth3(last3[2]?.amount || 0);
    setMonthLabels([
      last3[0]?.label || "Mes 1",
      last3[1]?.label || "Mes 2",
      last3[2]?.label || "Mes 3",
    ]);

    // 2. Jalar anticipos pendientes desde /planillas o /caja
    const adv = store.getEmployeePendingAdvances(empId);
    setPendingAdvances(adv.total);
    setAdvancesCount(adv.count);

    // 3. Calcular días de vacación según escala legal y días trabajados del último mes
    const hireDate = parseISO(emp.hire_date);
    const retDate = parseISO(retirementDate || getTodayDateString());
    const years = Math.max(0, differenceInYears(retDate, hireDate));
    const vacScale = years >= 10 ? 30 : years >= 5 ? 20 : 15;
    const monthsInCurrentYear = Math.max(0, differenceInMonths(retDate, addYears(hireDate, years)));
    const proportionalVacDays = Number(((vacScale / 12) * monthsInCurrentYear).toFixed(1));
    setVacationDays(proportionalVacDays > 0 ? proportionalVacDays : Number((vacScale / 2).toFixed(1)));

    const daysInLastMonth = Math.min(30, Math.max(0, retDate.getDate()));
    setAccruedDays(daysInLastMonth);
  };

  const handleSearchByCi = () => {
    const normalizedQuery = normalizeCi(ciSearch);
    if (!normalizedQuery) {
      setCiError("Ingrese un número de Carnet de Identidad (CI)");
      return;
    }

    const activeList = store.getEmployees().filter((e) => e.active);
    const exactMatch = activeList.find((e) => normalizeCi(e.document_id) === normalizedQuery);
    const partialMatch =
      exactMatch || activeList.find((e) => normalizeCi(e.document_id).includes(normalizedQuery));

    if (partialMatch) {
      handleSelectEmployee(partialMatch.id);
      return;
    }

    const inactiveMatch = store
      .getEmployees()
      .find((e) => !e.active && normalizeCi(e.document_id) === normalizedQuery);
    if (inactiveMatch) {
      setCiError(`El trabajador ${inactiveMatch.full_name} (CI: ${inactiveMatch.document_id}) figura como INACTIVO`);
      return;
    }

    setCiError("No se encontró ningún trabajador con ese CI");
  };

  const calculations = useMemo<MtepsBreakdown | null>(() => {
    if (!selectedEmployee) return null;

    const hireDate = parseISO(selectedEmployee.hire_date);
    const retDate = parseISO(retirementDate || getTodayDateString());
    const safeRetDate = retDate >= hireDate ? retDate : hireDate;

    const years = Math.max(0, differenceInYears(safeRetDate, hireDate));
    const anniversaryAfterYears = addYears(hireDate, years);
    const months = Math.max(0, differenceInMonths(safeRetDate, anniversaryAfterYears));
    const dateAfterMonths = addMonths(anniversaryAfterYears, months);
    const days = Math.min(30, Math.max(0, differenceInDays(safeRetDate, dateAfterMonths)));
    const totalCommercialDays = years * 360 + months * 30 + days;

    const promedioIndemnizable = Number(((month1 + month2 + month3) / 3).toFixed(2));

    // 1. Desahucio: 3 x Promedio Indemnizable SOLO si es Despido Intempestivo
    const desahucioPay =
      reason === "despido" ? Number((promedioIndemnizable * 3).toFixed(2)) : 0;

    // 2. Indemnización por tiempo de servicios (> 90 días continuos)
    let indemnizacion = 0;
    if (totalCommercialDays >= 90) {
      indemnizacion = Number(
        (
          promedioIndemnizable * years +
          (promedioIndemnizable / 12) * months +
          (promedioIndemnizable / 360) * days
        ).toFixed(2)
      );
    }

    // 3. Aguinaldo de Navidad (duodécimas gestión actual)
    const startOfYear = new Date(safeRetDate.getFullYear(), 0, 1);
    const aguinaldoStart = hireDate > startOfYear ? hireDate : startOfYear;
    const aguinaldoMonths = Math.max(0, differenceInMonths(safeRetDate, aguinaldoStart));
    const aguinaldoAfterMonths = addMonths(aguinaldoStart, aguinaldoMonths);
    const aguinaldoDays = Math.min(30, Math.max(0, differenceInDays(safeRetDate, aguinaldoAfterMonths)));
    const christmasBonus = Number(
      ((promedioIndemnizable / 12) * (aguinaldoMonths + aguinaldoDays / 30)).toFixed(2)
    );

    // 4. Vacaciones (días editables según escala legal)
    const vacationPay = Number(((promedioIndemnizable / 30) * Math.max(0, vacationDays)).toFixed(2));

    // 5. Sueldos devengados (días trabajados del último mes)
    const accruedSalaryPay = Number(
      ((promedioIndemnizable / 30) * Math.max(0, accruedDays)).toFixed(2)
    );

    const totalBeneficios = Number(
      (desahucioPay + indemnizacion + christmasBonus + vacationPay + accruedSalaryPay).toFixed(2)
    );
    const totalDeducciones = Number(
      (Math.max(0, pendingAdvances) + Math.max(0, otherDeductions)).toFixed(2)
    );
    const liquidoPagable = Math.max(0, Number((totalBeneficios - totalDeducciones).toFixed(2)));

    return {
      empName: selectedEmployee.full_name,
      empDocumentId: selectedEmployee.document_id,
      empPosition: selectedEmployee.position,
      hireDate: selectedEmployee.hire_date,
      retirementDate: retirementDate || getTodayDateString(),
      timeString: `${years} años, ${months} meses, ${days} días`,
      reasonLabel: REASON_LABELS[reason],
      month1,
      month2,
      month3,
      promedioIndemnizable,
      desahucioPay,
      indemnizacion,
      christmasBonus,
      vacationDays,
      vacationPay,
      accruedDays,
      accruedSalaryPay,
      totalBeneficios,
      pendingAdvances,
      otherDeductions,
      totalDeducciones,
      liquidoPagable,
      liquidoLiteral: numeroALetrasBolivianos(liquidoPagable),
      userNotes: notes.trim() || undefined,
    };
  }, [
    selectedEmployee,
    retirementDate,
    reason,
    month1,
    month2,
    month3,
    vacationDays,
    accruedDays,
    pendingAdvances,
    otherDeductions,
    notes,
  ]);

  const handleSave = () => {
    if (!selectedEmployee || !calculations) return;

    const confirmed = window.confirm(
      `¿Confirmar y procesar el Finiquito MTEPS para ${selectedEmployee.full_name}?\n\n` +
        `• Líquido Pagable: Bs. ${calculations.liquidoPagable.toLocaleString("es-BO", { minimumFractionDigits: 2 })}\n` +
        `• El empleado pasará a estado INACTIVO en Nómina.\n` +
        `• Se registrará el egreso automático en Libro de Caja (/caja).`
    );
    if (!confirmed) return;

    const totalMonths = Math.max(
      0,
      differenceInMonths(
        parseISO(calculations.retirementDate),
        parseISO(selectedEmployee.hire_date)
      )
    );

    const serializedNotes = `${notes.trim() ? notes.trim() + " | " : ""}${MTEPS_MARKER}${JSON.stringify(calculations)}`;

    const newSettlement = store.addSettlement({
      employee_id: selectedEmployee.id,
      settlement_date: calculations.retirementDate,
      reason,
      base_salary: calculations.promedioIndemnizable,
      time_worked_months: totalMonths,
      severance_pay: Number(
        (calculations.indemnizacion + calculations.desahucioPay + calculations.accruedSalaryPay).toFixed(2)
      ),
      vacation_pay: calculations.vacationPay,
      christmas_bonus_pay: calculations.christmasBonus,
      other_deductions: calculations.totalDeducciones,
      total_amount: calculations.liquidoPagable,
      notes: serializedNotes,
    });

    setSettlements((prev) => [newSettlement, ...prev]);
    const refreshed = store.getEmployees();
    setAllEmployees(refreshed);
    setEmployees(refreshed.filter((e) => e.active));
    setSelectedEmpId("");
    setOtherDeductions(0);
    setPendingAdvances(0);
    setNotes("");
    setSavedBanner(
      `Finiquito procesado para ${calculations.empName}. Empleado marcado INACTIVO y egreso registrado en /caja.`
    );
    setActivePrintData(calculations);
  };

  const buildBreakdownFromHistory = (s: EmployeeSettlement): MtepsBreakdown => {
    const parsed = parseMtepsFromNotes(s.notes);
    if (parsed) return parsed;

    const emp = allEmployees.find((e) => e.id === s.employee_id);
    const totalBen = s.severance_pay + s.vacation_pay + s.christmas_bonus_pay;
    const years = Math.floor(s.time_worked_months / 12);
    const months = Math.floor(s.time_worked_months % 12);

    return {
      empName: emp?.full_name || "Empleado",
      empDocumentId: emp?.document_id || "-",
      empPosition: emp?.position || "-",
      hireDate: emp?.hire_date || s.settlement_date,
      retirementDate: s.settlement_date,
      timeString: `${years} años, ${months} meses, 0 días`,
      reasonLabel: REASON_LABELS[s.reason] || s.reason,
      month1: s.base_salary,
      month2: s.base_salary,
      month3: s.base_salary,
      promedioIndemnizable: s.base_salary,
      desahucioPay: 0,
      indemnizacion: s.severance_pay,
      christmasBonus: s.christmas_bonus_pay,
      vacationDays: 0,
      vacationPay: s.vacation_pay,
      accruedDays: 0,
      accruedSalaryPay: 0,
      totalBeneficios: totalBen,
      pendingAdvances: 0,
      otherDeductions: s.other_deductions,
      totalDeducciones: s.other_deductions,
      liquidoPagable: s.total_amount,
      liquidoLiteral: numeroALetrasBolivianos(s.total_amount),
      userNotes: s.notes,
    };
  };

  const handlePrintPreview = () => {
    if (!calculations) return;
    setActivePrintData(calculations);
    setTimeout(() => {
      window.print();
    }, 120);
  };

  const handlePrintHistory = (s: EmployeeSettlement) => {
    setActivePrintData(buildBreakdownFromHistory(s));
    setTimeout(() => {
      window.print();
    }, 120);
  };

  return (
    <>
      <style jsx global>{`
        @media print {
          @page {
            size: letter portrait;
            margin: 12mm;
          }
          body {
            background: #ffffff !important;
          }
        }
      `}</style>

      <div className="print:hidden">
        <Header title="Cálculo de Finiquito Oficial MTEPS - Bolivia" />

        <div className="p-6 space-y-6 max-w-7xl mx-auto">
          <PageHeroBanner
            badge="Liquidación Oficial MTEPS · Bolivia"
            badgeIcon={<FileText className="w-3.5 h-3.5" />}
            title="Finiquito"
            description="Cálculo de indemnización, desahucio, aguinaldo, vacaciones y beneficios sociales conforme a la normativa laboral vigente."
          />

          {savedBanner && (
            <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 px-4 py-3 rounded-xl flex items-center justify-between gap-3 text-xs font-semibold">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{savedBanner}</span>
              </div>
              <button type="button" onClick={() => setSavedBanner(null)} className="text-emerald-700">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Panel Izquierdo: Parámetros y Base Salarial */}
            <div className="xl:col-span-5 bg-white p-6 rounded-xl border border-slate-200 shadow-xs space-y-5">
              <div className="border-b border-slate-100 pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Calculator className="w-4 h-4 text-orange-600" />
                    <span>Parámetros de Liquidación (LGT)</span>
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Conectado a Nómina, Planillas y Anticipos
                  </p>
                </div>
              </div>

              <div className="space-y-4">
                {/* Buscador rápido por Carnet de Identidad (CI) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Buscar por Carnet de Identidad (CI)
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={ciSearch}
                        onChange={(e) => {
                          setCiSearch(e.target.value);
                          if (ciError) setCiError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSearchByCi();
                          }
                        }}
                        placeholder="Ej: 5192837 o CI-5192837"
                        className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs font-mono focus:ring-2 focus:ring-orange-500 bg-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSearchByCi}
                      className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                    >
                      <Search className="w-3.5 h-3.5" />
                      <span>Buscar</span>
                    </button>
                  </div>
                  {ciError && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{ciError}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Empleado a Retirar *
                  </label>
                  <select
                    value={selectedEmpId}
                    onChange={(e) => handleSelectEmployee(e.target.value)}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 font-medium"
                  >
                    <option value="">-- Seleccionar Trabajador Activo --</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                {selectedEmployee && (
                  <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2.5">
                    <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-7 h-7 rounded-full bg-orange-100 text-orange-700 flex items-center justify-center shrink-0">
                          <UserCheck className="w-3.5 h-3.5" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {selectedEmployee.full_name}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            CI: {selectedEmployee.document_id}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                          selectedEmployee.active
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                            : "bg-rose-100 text-rose-800 border border-rose-200"
                        }`}
                      >
                        {selectedEmployee.active ? "ACTIVO" : "INACTIVO"}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-x-3 gap-y-2">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Cargo</span>
                        <span className="font-semibold text-slate-800">{selectedEmployee.position}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Modalidad</span>
                        <span className="font-bold uppercase text-slate-800">
                          {selectedEmployee.contract_type}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Fecha de Inicio</span>
                        <span className="font-bold text-slate-800">
                          {new Date(`${selectedEmployee.hire_date}T12:00:00`).toLocaleDateString("es-BO")}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Antigüedad Exacta</span>
                        <span className="font-bold text-orange-700">{calculations?.timeString}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Haber Básico Actual</span>
                        <span className="font-mono font-bold text-slate-900">
                          Bs. {selectedEmployee.base_salary.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase">Frecuencia de Pago</span>
                        <span className="font-semibold capitalize text-slate-800">
                          {selectedEmployee.pay_frequency}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Fecha de Conclusión *
                  </label>
                  <input
                    type="date"
                    value={retirementDate}
                    onChange={(e) => setRetirementDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                {/* Base Salarial últimos 3 meses */}
                {selectedEmployee && (
                  <div className="border-t border-slate-100 pt-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">
                        Base Salarial (Últimos 3 Meses - Planillas)
                      </span>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        Prom: Bs. {calculations?.promedioIndemnizable.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-500 truncate mb-0.5" title={monthLabels[0]}>
                          1. {monthLabels[0]}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={month1}
                          onChange={(e) => setMonth1(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 truncate mb-0.5" title={monthLabels[1]}>
                          2. {monthLabels[1]}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={month2}
                          onChange={(e) => setMonth2(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 truncate mb-0.5" title={monthLabels[2]}>
                          3. {monthLabels[2]}
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={month3}
                          onChange={(e) => setMonth3(Number(e.target.value))}
                          className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-bold"
                        />
                      </div>
                    </div>

                    {/* Ajustes de Vacaciones y Sueldos devengados */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Días Vacación Pendientes
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={vacationDays}
                          onChange={(e) => setVacationDays(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Días Sueldo Devengado (Últ. mes)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="30"
                          value={accruedDays}
                          onChange={(e) => setAccruedDays(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-mono font-semibold"
                        />
                      </div>
                    </div>

                    {/* Deducciones */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Anticipos Pendientes ({advancesCount})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={pendingAdvances}
                          onChange={(e) => setPendingAdvances(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-rose-200 bg-rose-50/40 rounded-lg text-xs font-mono font-bold text-rose-800"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                          Otras Deducciones (Bs.)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={otherDeductions}
                          onChange={(e) => setOtherDeductions(Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Observaciones / Notas
                      </label>
                      <input
                        type="text"
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Ej: Entrega de herramientas y uniforme conforme"
                        className="w-full px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Panel Derecho: Vista Previa del Finiquito Oficial MTEPS */}
            <div className="xl:col-span-7 bg-white p-6 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
              {!calculations ? (
                <div className="flex flex-col items-center justify-center py-20 text-center text-slate-400">
                  <Landmark className="w-12 h-12 text-slate-300 mb-3" />
                  <p className="font-semibold text-slate-600 text-sm">
                    Seleccione un trabajador activo para calcular el Finiquito MTEPS
                  </p>
                  <p className="text-xs text-slate-400 mt-1 max-w-md">
                    Se cargarán automáticamente sus últimos 3 totales ganados de Planillas, antigüedad exacta y anticipos pendientes.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700">
                        Vista Previa · Formulario Único MTEPS Bolivia
                      </span>
                      <h3 className="text-lg font-black text-slate-900">{calculations.empName}</h3>
                    </div>
                    <button
                      type="button"
                      onClick={handlePrintPreview}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 transition cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>Imprimir Vista Previa</span>
                    </button>
                  </div>

                  {/* Cuadro II: Beneficios Sociales */}
                  <div className="space-y-2 text-xs">
                    <div className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                      II. Liquidación de Beneficios Sociales
                    </div>
                    <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                      <div className="px-4 py-2.5 flex justify-between bg-slate-50/50">
                        <span className="text-slate-600">
                          1. Desahucio (3 sueldos promedio · {calculations.reasonLabel})
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          Bs. {calculations.desahucioPay.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between">
                        <span className="text-slate-600">
                          2. Indemnización por Tiempo de Servicios ({calculations.timeString})
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          Bs. {calculations.indemnizacion.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between bg-slate-50/50">
                        <span className="text-slate-600">3. Aguinaldo de Navidad (Duodécimas gestión actual)</span>
                        <span className="font-mono font-bold text-slate-900">
                          Bs. {calculations.christmasBonus.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between">
                        <span className="text-slate-600">
                          4. Vacaciones Pendientes ({calculations.vacationDays} días)
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          Bs. {calculations.vacationPay.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between bg-slate-50/50">
                        <span className="text-slate-600">
                          5. Sueldos Devengados ({calculations.accruedDays} días último mes)
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          Bs. {calculations.accruedSalaryPay.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-2.5 flex justify-between bg-emerald-50 font-bold text-emerald-900">
                        <span>TOTAL BENEFICIOS SOCIALES</span>
                        <span className="font-mono">
                          Bs. {calculations.totalBeneficios.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Cuadro III: Deducciones y Líquido Pagable */}
                  <div className="space-y-2 text-xs">
                    <div className="font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                      III. Deducciones y Líquido Pagable
                    </div>
                    <div className="border border-slate-200 rounded-xl overflow-hidden divide-y divide-slate-100">
                      <div className="px-4 py-2 flex justify-between text-rose-700">
                        <span>(-) Anticipos Pendientes</span>
                        <span className="font-mono font-bold">
                          -Bs. {calculations.pendingAdvances.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-2 flex justify-between text-rose-700">
                        <span>(-) Otras Deducciones</span>
                        <span className="font-mono font-bold">
                          -Bs. {calculations.otherDeductions.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <div className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-900 text-white">
                        <div>
                          <div className="text-[10px] uppercase tracking-wider text-orange-400 font-bold">
                            Líquido Pagable Total
                          </div>
                          <div className="text-[11px] text-slate-300 mt-0.5">
                            SON: {calculations.liquidoLiteral}
                          </div>
                        </div>
                        <div className="text-2xl font-mono font-black text-emerald-400">
                          Bs. {calculations.liquidoPagable.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Alerta y botón de procesamiento */}
                  <div className="pt-2 space-y-3">
                    <div className="flex items-start gap-2 text-[11px] text-amber-800 bg-amber-50 p-3 rounded-lg border border-amber-200">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>
                        Al procesar, el trabajador pasará automáticamente a <strong>INACTIVO</strong> en Nómina y se registrará el egreso de{" "}
                        <strong>Bs. {calculations.liquidoPagable.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</strong> en el Libro de Caja.
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={handleSave}
                      className="w-full py-3 bg-orange-600 hover:bg-orange-500 text-white font-bold text-sm rounded-xl shadow-md flex items-center justify-center gap-2 transition cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>Procesar y Emitir Finiquito Oficial</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Historial de Finiquitos Emitidos */}
          <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-800 flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-600" />
                <span>Historial de Finiquitos Emitidos ({settlements.length})</span>
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-semibold text-[11px]">
                    <th className="p-3.5">Fecha</th>
                    <th className="p-3.5">Trabajador</th>
                    <th className="p-3.5">Motivo</th>
                    <th className="p-3.5 text-right">Prom. Indemnizable</th>
                    <th className="p-3.5 text-right">Líquido Pagable</th>
                    <th className="p-3.5 text-center">Documento MTEPS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {settlements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No hay finiquitos emitidos aún.
                      </td>
                    </tr>
                  ) : (
                    settlements.map((s) => {
                      const emp = allEmployees.find((e) => e.id === s.employee_id);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="p-3.5 font-medium text-slate-700">
                            {new Date(`${s.settlement_date}T12:00:00`).toLocaleDateString("es-BO")}
                          </td>
                          <td className="p-3.5 font-bold text-slate-900">
                            {emp?.full_name || "Empleado"}
                          </td>
                          <td className="p-3.5">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px]">
                              {REASON_LABELS[s.reason] || s.reason}
                            </span>
                          </td>
                          <td className="p-3.5 text-right font-mono text-slate-700">
                            Bs. {s.base_salary.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3.5 text-right font-mono font-bold text-emerald-700">
                            Bs. {s.total_amount.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                          </td>
                          <td className="p-3.5 text-center">
                            <button
                              type="button"
                              onClick={() => handlePrintHistory(s)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px] transition cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Imprimir MTEPS</span>
                            </button>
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
      </div>

      {/* VISTA DE IMPRESIÓN OFICIAL MTEPS BOLIVIA (TAMAÑO CARTA) */}
      {activePrintData && (
        <div className="hidden print:block text-slate-900 text-[11px] leading-snug font-sans">
          {/* Encabezado Oficial */}
          <div className="text-center border-b-2 border-slate-900 pb-2 mb-3">
            <p className="text-[10px] font-bold tracking-widest uppercase">
              ESTADO PLURINACIONAL DE BOLIVIA
            </p>
            <h1 className="text-sm font-black uppercase tracking-wide">
              MINISTERIO DE TRABAJO, EMPLEO Y PREVISIÓN SOCIAL
            </h1>
            <h2 className="text-xs font-extrabold uppercase mt-0.5 text-slate-800">
              FORMULARIO ÚNICO DE FINIQUITO DE BENEFICIOS SOCIALES
            </h2>
          </div>

          {/* CUADRO I: DATOS GENERALES */}
          <div className="border border-slate-800 mb-3">
            <div className="bg-slate-200 px-2.5 py-1 font-bold uppercase text-[10px] border-b border-slate-800">
              I. DATOS GENERALES
            </div>
            <div className="p-2.5 grid grid-cols-2 gap-x-6 gap-y-1.5">
              <div>
                <span className="font-bold">Razón Social / Empleador:</span> INCEGUA S.R.L.
              </div>
              <div>
                <span className="font-bold">Lugar y Fecha:</span>{" "}
                {new Date(`${activePrintData.retirementDate}T12:00:00`).toLocaleDateString("es-BO")}
              </div>
              <div>
                <span className="font-bold">Nombre del Trabajador:</span> {activePrintData.empName}
              </div>
              <div>
                <span className="font-bold">Cédula de Identidad:</span> {activePrintData.empDocumentId}
              </div>
              <div>
                <span className="font-bold">Cargo / Ocupación:</span> {activePrintData.empPosition}
              </div>
              <div>
                <span className="font-bold">Motivo del Retiro:</span> {activePrintData.reasonLabel}
              </div>
              <div>
                <span className="font-bold">Fecha de Ingreso:</span>{" "}
                {new Date(`${activePrintData.hireDate}T12:00:00`).toLocaleDateString("es-BO")}
              </div>
              <div>
                <span className="font-bold">Fecha de Retiro:</span>{" "}
                {new Date(`${activePrintData.retirementDate}T12:00:00`).toLocaleDateString("es-BO")}
              </div>
              <div>
                <span className="font-bold">Tiempo de Servicios:</span> {activePrintData.timeString}
              </div>
              <div>
                <span className="font-bold">Promedio Indemnizable (3 últimos meses):</span> Bs.{" "}
                {activePrintData.promedioIndemnizable.toLocaleString("es-BO", {
                  minimumFractionDigits: 2,
                })}
              </div>
            </div>
            <div className="border-t border-slate-400 px-2.5 py-1 bg-slate-50 flex justify-between text-[10px]">
              <span>
                Mes 1: Bs. {activePrintData.month1.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
              <span>
                Mes 2: Bs. {activePrintData.month2.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
              <span>
                Mes 3: Bs. {activePrintData.month3.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          {/* CUADRO II: BENEFICIOS SOCIALES */}
          <div className="border border-slate-800 mb-3">
            <div className="bg-slate-200 px-2.5 py-1 font-bold uppercase text-[10px] border-b border-slate-800">
              II. LIQUIDACIÓN DE BENEFICIOS SOCIALES (LEY GENERAL DEL TRABAJO)
            </div>
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-slate-400 bg-slate-50">
                  <th className="text-left px-2.5 py-1">Concepto</th>
                  <th className="text-left px-2.5 py-1">Detalle / Base de Cálculo</th>
                  <th className="text-right px-2.5 py-1">Importe (Bs.)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                <tr>
                  <td className="px-2.5 py-1.5 font-semibold">Desahucio</td>
                  <td className="px-2.5 py-1.5">{activePrintData.reasonLabel} (3 sueldos si despido)</td>
                  <td className="px-2.5 py-1.5 text-right font-mono">
                    {activePrintData.desahucioPay.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-semibold">Indemnización por Tiempo de Servicios</td>
                  <td className="px-2.5 py-1.5">{activePrintData.timeString}</td>
                  <td className="px-2.5 py-1.5 text-right font-mono">
                    {activePrintData.indemnizacion.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-semibold">Aguinaldo de Navidad</td>
                  <td className="px-2.5 py-1.5">Duodécimas proporcionales gestión actual</td>
                  <td className="px-2.5 py-1.5 text-right font-mono">
                    {activePrintData.christmasBonus.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-semibold">Vacaciones No Gozadas</td>
                  <td className="px-2.5 py-1.5">{activePrintData.vacationDays} días pendientes</td>
                  <td className="px-2.5 py-1.5 text-right font-mono">
                    {activePrintData.vacationPay.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1.5 font-semibold">Sueldos Devengados</td>
                  <td className="px-2.5 py-1.5">{activePrintData.accruedDays} días trabajados último mes</td>
                  <td className="px-2.5 py-1.5 text-right font-mono">
                    {activePrintData.accruedSalaryPay.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr className="bg-slate-100 font-bold border-t border-slate-800">
                  <td colSpan={2} className="px-2.5 py-1.5 text-right uppercase">
                    Total Beneficios Sociales:
                  </td>
                  <td className="px-2.5 py-1.5 text-right font-mono">
                    Bs. {activePrintData.totalBeneficios.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* CUADRO III: DEDUCCIONES Y LÍQUIDO PAGABLE */}
          <div className="border border-slate-800 mb-4">
            <div className="bg-slate-200 px-2.5 py-1 font-bold uppercase text-[10px] border-b border-slate-800">
              III. DEDUCCIONES Y LÍQUIDO PAGABLE
            </div>
            <table className="w-full text-[11px]">
              <tbody className="divide-y divide-slate-300">
                <tr>
                  <td className="px-2.5 py-1">(-) Anticipos de Sueldo / Préstamos</td>
                  <td className="px-2.5 py-1 text-right font-mono">
                    {activePrintData.pendingAdvances.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr>
                  <td className="px-2.5 py-1">(-) Otras Deducciones Legales</td>
                  <td className="px-2.5 py-1 text-right font-mono">
                    {activePrintData.otherDeductions.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr className="font-semibold bg-slate-50">
                  <td className="px-2.5 py-1 text-right uppercase">Total Deducciones:</td>
                  <td className="px-2.5 py-1 text-right font-mono">
                    Bs. {activePrintData.totalDeducciones.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
                <tr className="bg-slate-200 font-black border-t-2 border-slate-900 text-xs">
                  <td className="px-2.5 py-2 uppercase">LÍQUIDO PAGABLE TOTAL:</td>
                  <td className="px-2.5 py-2 text-right font-mono">
                    Bs. {activePrintData.liquidoPagable.toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                  </td>
                </tr>
              </tbody>
            </table>
            <div className="border-t border-slate-800 px-2.5 py-1.5 text-[10px] font-bold">
              SON: {activePrintData.liquidoLiteral}
            </div>
          </div>

          {activePrintData.userNotes && (
            <div className="border border-slate-400 px-2.5 py-1.5 mb-4 text-[10px]">
              <span className="font-bold">Observaciones:</span> {activePrintData.userNotes}
            </div>
          )}

          {/* Declaración y Firmas Oficiales */}
          <p className="text-[10px] text-justify mb-10">
            Yo, <strong>{activePrintData.empName}</strong>, con C.I. <strong>{activePrintData.empDocumentId}</strong>,
            declaro haber recibido de <strong>INCEGUA S.R.L.</strong> la suma total de{" "}
            <strong>Bs. {activePrintData.liquidoPagable.toLocaleString("es-BO", { minimumFractionDigits: 2 })}</strong>{" "}
            ({activePrintData.liquidoLiteral}) por concepto de liquidación total y definitiva de mis beneficios sociales,
            no teniendo reclamo posterior que formular conforme a la Ley General del Trabajo.
          </p>

          <div className="grid grid-cols-3 gap-6 pt-8 text-center text-[10px]">
            <div>
              <div className="border-t border-slate-900 pt-1 font-bold uppercase">
                EMPLEADOR / INCEGUA S.R.L.
              </div>
              <div className="text-slate-600">Firma y Sello</div>
            </div>
            <div>
              <div className="border-t border-slate-900 pt-1 font-bold uppercase">
                TRABAJADOR (CONFORME)
              </div>
              <div className="text-slate-600">C.I.: {activePrintData.empDocumentId}</div>
            </div>
            <div>
              <div className="border-t border-slate-900 pt-1 font-bold uppercase">
                INSPECTOR DE TRABAJO
              </div>
              <div className="text-slate-600">V°B° MTEPS - Bolivia</div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
