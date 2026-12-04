"use client";

import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { store } from "@/lib/store";
import { ProductionBatch, BrickType, Employee } from "@/types/database.types";
import React, { useEffect, useState, useRef, Fragment } from "react";
import { Factory, Plus, Flame, CheckCircle, Calendar, Layers, Layers3, RefreshCw, X, Printer, FileText, FileSpreadsheet, Filter, PackageCheck, FlaskConical, ChevronDown, ChevronRight, Hash, Clock, User, Trash2, AlertTriangle } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { productionBatchSchema, ProductionBatchInput } from "@/lib/validations/production.schema";
import { getTodayDateString } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import { AuditLogger } from "@/lib/audit-logger";
import { supabaseSync } from "@/lib/supabase-sync";
import { canEditOrDelete } from "@/lib/role-validator";
import { getCurrentUserSession } from "@/actions/auth";

function parseInsumos(notes?: string) {
  if (!notes) {
    return {
      arcillaM3: "15 m³",
      aguaLitros: "500 L",
      combustibleKg: "120 kg",
      aserrinKg: "40 kg",
      aditivosKg: "5 kg",
      userNotes: "",
    };
  }

  let userNotes = notes;
  let insumosPart = notes;

  if (notes.includes("] • ")) {
    const parts = notes.split("] • ");
    insumosPart = parts[0];
    userNotes = parts.slice(1).join("] • ");
  } else if (notes.startsWith("[INSUMOS:") || notes.startsWith("INSUMOS:")) {
    userNotes = "";
  }

  const arcilla = insumosPart.match(/Arcilla:\s*([^,\]]+)/i)?.[1]?.trim() || "15 m³";
  const agua = insumosPart.match(/Agua:\s*([^,\]]+)/i)?.[1]?.trim() || "500 L";
  const combustible = insumosPart.match(/Combustible:\s*([^,\]]+)/i)?.[1]?.trim() || "120 kg";
  const aserrin = insumosPart.match(/Aserrín:\s*([^,\]]+)/i)?.[1]?.trim() || "40 kg";
  const aditivos = insumosPart.match(/Aditivos:\s*([^,\]]+)/i)?.[1]?.trim() || "5 kg";

  return {
    arcillaM3: arcilla.endsWith("m³") ? arcilla : `${arcilla} m³`,
    aguaLitros: agua.endsWith("L") ? agua : `${agua} L`,
    combustibleKg: combustible.endsWith("kg") ? combustible : `${combustible} kg`,
    aserrinKg: aserrin.endsWith("kg") ? aserrin : `${aserrin} kg`,
    aditivosKg: aditivos.endsWith("kg") ? aditivos : `${aditivos} kg`,
    userNotes,
  };
}

export default function ProduccionPage() {
  const [batches, setBatches] = useState<ProductionBatch[]>([]);
  const [brickTypes, setBrickTypes] = useState<BrickType[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [batchToDelete, setBatchToDelete] = useState<ProductionBatch | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [currentUserRole, setCurrentUserRole] = useState<string>("superadmin");

  // Estado para controlar la fila expandida por número de vaciado / fecha
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  // Estado para las cantidades producidas por cada tipo de ladrillo (Ingreso masivo por día)
  const [brickQuantities, setBrickQuantities] = useState<Record<string, number>>({});

  // Estado estructurado para Insumos Utilizados en la Producción
  const [insumos, setInsumos] = useState({
    arcillaM3: 15,
    aguaLitros: 500,
    combustibleKg: 120,
    aserrinKg: 40,
    aditivosKg: 5,
  });

  // Estados de la Hoja de Control Físico (Sección 6 y Firmas)
  const [noProductionReason, setNoProductionReason] = useState("");
  const [supervisorName, setSupervisorName] = useState("Victor Rodolfo (Supervisor Planta)");
  const [digitadorName, setDigitadorName] = useState("Darinka Arias (Digitador Oficina)");

  // Filtros de tabla
  const [selectedHornoFilter, setSelectedHornoFilter] = useState<string>("todos");
  const [selectedMonthFilter, setSelectedMonthFilter] = useState<string>("todos");

  const firstInputRef = useRef<HTMLElement | null>(null);

  const {
    register: registerBatch,
    handleSubmit: handleSubmitBatch,
    reset: resetBatch,
    watch: watchBatch,
    formState: { errors: batchErrors },
  } = useForm<ProductionBatchInput>({
    resolver: zodResolver(productionBatchSchema),
    defaultValues: {
      productionDate: getTodayDateString(),
      brickTypeId: "multi-entry",
      operatorId: "",
      shift: "mañana",
      quantityProduced: 0,
      status: "terminado",
      folioNumber: "",
      horno: "Horno 1",
      horaVaciado: "",
      sectorAsignado: "",
      crewIds: [],
      notes: "",
    },
  });

  const watchedOperatorId = watchBatch("operatorId");
  const selectedOperatorName =
    employees.find((e) => e.id === watchedOperatorId)?.full_name ||
    "Operario no seleccionado";

  const loadData = () => {
    setBatches(store.getProductionBatches());
    const loadedTypes = store.getBrickTypes();
    setBrickTypes(loadedTypes);
    setEmployees(store.getEmployees().filter((e) => e.active));

    // Inicializar mapa de cantidades por tipo de ladrillo
    const initialQty: Record<string, number> = {};
    loadedTypes.forEach((bt, idx) => {
      initialQty[bt.id] = idx === 0 ? 2500 : idx === 1 ? 1800 : 0;
    });
    setBrickQuantities(initialQty);
  };

  useEffect(() => {
    loadData();

    const fetchRole = async () => {
      try {
        const session = await getCurrentUserSession();
        if (session && session.role) {
          setCurrentUserRole(session.role);
        } else {
          setCurrentUserRole(store.getCurrentRole());
        }
      } catch (e) {
        setCurrentUserRole(store.getCurrentRole());
      }
    };
    fetchRole();

    const handleRoleChanged = (e: any) => {
      const newRole = e?.detail || store.getCurrentRole();
      setCurrentUserRole(newRole);
    };

    const handleBatchesUpdated = () => {
      loadData();
    };
    window.addEventListener("erp_batches_updated", handleBatchesUpdated);
    window.addEventListener("erp_role_changed", handleRoleChanged);
    return () => {
      window.removeEventListener("erp_batches_updated", handleBatchesUpdated);
      window.removeEventListener("erp_role_changed", handleRoleChanged);
    };
  }, []);

  const allowEditOrDelete = canEditOrDelete(currentUserRole);

  const openDeleteConfirmation = (batch: ProductionBatch) => {
    if (!allowEditOrDelete) return;
    setBatchToDelete(batch);
    setIsDeleteModalOpen(true);
  };

  const confirmDeleteBatch = async () => {
    if (!batchToDelete || !allowEditOrDelete) return;
    setIsDeleting(true);

    const batch = batchToDelete;
    const brickName = batch.brick_type?.name || "Ladrillo";
    const qty = batch.quantity_produced?.toLocaleString() || "0";
    const fecha = batch.production_date;
    const horno = batch.horno || "Horno 1";
    const folio = batch.folio_number ? ` (Form: ${batch.folio_number.replace("FOL-", "")})` : "";

    // 1. Confirmar eliminación en Supabase primero
    const res = await supabaseSync.pushChangeDetailed("production_batches", "delete", undefined, batch.id);
    if (!res.success) {
      window.alert(
        `No se pudo eliminar el vaciado de producción en Supabase:\n\n${res.error || "Error desconocido"}`
      );
      setIsDeleting(false);
      return;
    }

    // 2. Eliminar de la memoria local y localStorage
    store.deleteProductionBatch(batch.id, true);

    // 3. Registro explícito de auditoría inmutable
    AuditLogger.log({
      action: "DELETE",
      severity: "high",
      module: "produccion",
      entity_id: batch.id,
      description: `Eliminación de vaciado de producción: ${qty} unid. de ${brickName} en ${horno} (Fecha: ${fecha})${folio}`,
      details: {
        batch_id: batch.id,
        folio_number: batch.folio_number,
        horno: batch.horno,
        production_date: batch.production_date,
        brick_type: brickName,
        brick_type_id: batch.brick_type_id,
        quantity_produced: batch.quantity_produced,
        operator: batch.operator?.full_name,
        shift: batch.shift,
        notes: batch.notes,
        deleted_at: new Date().toISOString()
      }
    });

    // 4. Recargar datos en la UI y cerrar modal
    loadData();
    setIsDeleting(false);
    setIsDeleteModalOpen(false);
    setBatchToDelete(null);
  };

  const handleDeleteBatch = (batch: ProductionBatch) => {
    openDeleteConfirmation(batch);
  };

  useEffect(() => {
    if (isBatchModalOpen && firstInputRef.current) {
      setTimeout(() => firstInputRef.current?.focus(), 100);
    }
  }, [isBatchModalOpen]);

  const handleQuantityChange = (brickTypeId: string, rawValue: string) => {
    if (rawValue === "") {
      setBrickQuantities((prev) => ({ ...prev, [brickTypeId]: 0 }));
      return;
    }
    const parsed = parseInt(rawValue, 10);
    const finalVal = isNaN(parsed) ? 0 : Math.max(0, Math.floor(parsed));
    setBrickQuantities((prev) => ({
      ...prev,
      [brickTypeId]: finalVal,
    }));
  };

  const totalDayQuantity = Object.values(brickQuantities).reduce((acc, curr) => acc + (curr || 0), 0);

  const onSubmitBatch = (data: ProductionBatchInput) => {
    const itemsToSave = Object.entries(brickQuantities).filter(([_, qty]) => qty > 0);

    if (itemsToSave.length === 0 && !noProductionReason.trim()) {
      alert("Por favor ingrese una cantidad mayor a cero para al menos un tipo de ladrillo, o complete la Sección 6 justificando la actividad en caso de que no haya habido producción.");
      return;
    }

    // Formatear texto de insumos consumidos
    const insumosText = `Arcilla: ${insumos.arcillaM3}m³, Agua: ${insumos.aguaLitros}L, Combustible: ${insumos.combustibleKg}kg, Aserrín: ${insumos.aserrinKg}kg, Aditivos: ${insumos.aditivosKg}kg`;
    
    let fullNotes = `[INSUMOS: ${insumosText}]`;
    if (data.notes && data.notes.trim()) {
      fullNotes += ` • [OBSERVACIONES: ${data.notes.trim()}]`;
    }
    if (noProductionReason && noProductionReason.trim()) {
      fullNotes += ` • [NO PRODUCCIÓN / ACTIVIDAD ALTERNATIVA: ${noProductionReason.trim()}]`;
    }
    if (supervisorName && supervisorName.trim()) {
      fullNotes += ` • [SUPERVISOR: ${supervisorName.trim()}]`;
    }
    if (digitadorName && digitadorName.trim()) {
      fullNotes += ` • [DIGITADOR: ${digitadorName.trim()}]`;
    }

    const todayStr = getTodayDateString();

    if (itemsToSave.length > 0) {
      itemsToSave.forEach(([brickTypeId, qty]) => {
        store.upsertProductionBatch({
          production_date: todayStr,
          brick_type_id: brickTypeId,
          operator_id: data.operatorId,
          shift: data.shift,
          quantity_produced: qty,
          status: data.status,
          folio_number: data.folioNumber || undefined,
          horno: data.horno || "Horno 1",
          hora_vaciado: data.horaVaciado || undefined,
          sector_asignado: data.sectorAsignado || undefined,
          notes: fullNotes,
        });
      });
    } else {
      // Registrar jornada de trabajo cuando no hubo producción
      store.upsertProductionBatch({
        production_date: todayStr,
        brick_type_id: brickTypes[0]?.id || "brick-1",
        operator_id: data.operatorId,
        shift: data.shift,
        quantity_produced: 0,
        status: "verde",
        folio_number: data.folioNumber || undefined,
        horno: data.horno || "Horno 1",
        hora_vaciado: data.horaVaciado || undefined,
        sector_asignado: data.sectorAsignado || undefined,
        notes: fullNotes,
      });
    }

    setIsBatchModalOpen(false);
    resetBatch();
    setNoProductionReason("");
    loadData();
  };

  const handlePrintPhysicalSheet = () => {
    window.print();
  };

  const { ref: folioRef, ...folioRegister } = registerBatch("folioNumber");

  // Meses disponibles en los registros
  const availableMonths = Array.from(
    new Set(batches.map((b) => (b.production_date || "").slice(0, 7)).filter(Boolean))
  ).sort((a, b) => b.localeCompare(a));

  // Filtrado de lotes
  const filteredBatches = batches.filter((b) => {
    const batchHorno = (b.horno || "Horno 1").trim().toLowerCase();
    const matchHorno =
      selectedHornoFilter === "todos" || batchHorno === selectedHornoFilter.trim().toLowerCase();
    const matchMonth =
      selectedMonthFilter === "todos" || (b.production_date || "").startsWith(selectedMonthFilter);
    return matchHorno && matchMonth;
  });

  // Calcular el total de piezas de toda la jornada / vaciado correspondiente al folio o grupo
  const getVaciadoTotalQuantity = (batch: ProductionBatch) => {
    if (batch.folio_number) {
      return batches
        .filter((item) => item.folio_number === batch.folio_number)
        .reduce((acc, item) => acc + item.quantity_produced, 0);
    }
    return batches
      .filter(
        (item) =>
          item.production_date === batch.production_date &&
          item.operator_id === batch.operator_id &&
          item.shift === batch.shift &&
          item.horno === batch.horno
      )
      .reduce((acc, item) => acc + item.quantity_produced, 0);
  };

  // Cálculo de totales por Horno (únicamente Horno 1, Horno 2) dinámicos según filtros
  const hornosList = ["Horno 1", "Horno 2"];
  const totalProductionByHorno = hornosList.map((h) => {
    const qty = filteredBatches
      .filter((b) => (b.horno || "Horno 1") === h)
      .reduce((acc, curr) => acc + curr.quantity_produced, 0);
    return { horno: h, quantity: qty };
  });

  const grandTotalProduction = totalProductionByHorno.reduce((acc, curr) => acc + curr.quantity, 0);

  const handleOpenBatchModal = () => {
    const nextFolio = store.getNextFolioNumber();
    const initialQty: Record<string, number> = {};
    brickTypes.forEach((bt, idx) => {
      initialQty[bt.id] = idx === 0 ? 2500 : idx === 1 ? 1800 : 0;
    });
    setBrickQuantities(initialQty);
    setInsumos({
      arcillaM3: 15,
      aguaLitros: 500,
      combustibleKg: 120,
      aserrinKg: 40,
      aditivosKg: 5,
    });
    setNoProductionReason("");

    resetBatch({
      productionDate: getTodayDateString(),
      brickTypeId: brickTypes.length > 0 ? brickTypes[0].id : "multi-entry",
      operatorId: employees.length > 0 ? employees[0].id : "",
      shift: "mañana",
      quantityProduced: 0,
      status: "terminado",
      folioNumber: nextFolio,
      horno: "Horno 1",
      horaVaciado: "",
      sectorAsignado: "",
      crewIds: [],
      notes: "",
    });
    setIsBatchModalOpen(true);
  };

  return (
    <>
      <Header title="Producción & Registro de Vaciados Diarios" />

      <div className={isBatchModalOpen || isPrintModalOpen ? "hidden" : "p-6 space-y-6 print:hidden"}>
        {/* Bar de Acciones */}
        <PageHeroBanner
          badge="Moldeo & Vaciado"
          badgeIcon={<Factory className="w-3.5 h-3.5" />}
          title="Control de Moldeo & Vaciado en Planta"
          description={
            <>
              Ingreso rápido de la producción diaria completa por <strong>Horno</strong>, <strong>Día</strong>,{" "}
              <strong>Insumos</strong> y <strong>Todos los Ladrillos</strong>.
            </>
          }
          actions={
            <>
              <button
                onClick={() => setIsPrintModalOpen(true)}
                className="flex items-center space-x-2 bg-slate-800 hover:bg-slate-900 text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4 text-orange-400" />
                <span>Imprimir Hoja de Control Físico</span>
              </button>

              <button
                onClick={handleOpenBatchModal}
                className="inline-flex items-center space-x-2 bg-white text-orange-700 hover:bg-orange-50 font-bold px-5 py-2.5 rounded-xl shadow-md transition-all transform active:scale-95 cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span>Registrar Producción Diaria</span>
              </button>
            </>
          }
        />

        {/* Resumen de Producción por Horno (Horno 1, Horno 2) + Total */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {totalProductionByHorno.map((item, idx) => {
            const hornoPalette =
              idx === 0 || item.horno.includes("1")
                ? { text: "#B45309", iconBg: "#FEF3C7", iconBorder: "#F59E0B" }
                : idx === 1 || item.horno.includes("2")
                  ? { text: "#0369A1", iconBg: "#E0F2FE", iconBorder: "#0284C7" }
                  : { text: "#6D28D9", iconBg: "#EDE9FE", iconBorder: "#8B5CF6" };

            return (
              <div key={item.horno} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
                <div>
                  <span
                    className="text-[11px] font-bold block uppercase tracking-tight"
                    style={{ color: hornoPalette.text }}
                  >
                    {item.horno}
                  </span>
                  <span className="text-lg font-mono font-bold text-slate-900">
                    {item.quantity.toLocaleString()}{" "}
                    <span className="text-[10px] font-normal text-slate-500">unid.</span>
                  </span>
                </div>
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center"
                  style={{
                    backgroundColor: hornoPalette.iconBg,
                    border: `1px solid ${hornoPalette.iconBorder}`,
                    color: hornoPalette.text,
                  }}
                >
                  <Flame className="w-5 h-5" />
                </div>
              </div>
            );
          })}
          
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex items-center justify-between">
            <div>
              <span
                className="text-[11px] font-black block uppercase tracking-tight"
                style={{ color: "#15803D" }}
              >
                Total Vaciado
              </span>
              <span className="text-lg font-mono font-black text-slate-900">
                {grandTotalProduction.toLocaleString()}{" "}
                <span className="text-[10px] font-bold" style={{ color: "#15803D" }}>
                  unid.
                </span>
              </span>
            </div>
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center"
              style={{
                backgroundColor: "#DCFCE7",
                border: "1px solid #86EFAC",
                color: "#15803D",
              }}
            >
              <Layers className="w-5 h-5" />
            </div>
          </div>
        </div>

        {/* Matriz de Vaciados Registrados con Filtros por Horno y Tipo de Ladrillo */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div>
              <h4 className="font-bold text-slate-800 text-sm">Historial de Vaciados Registrados por Día y Horno</h4>
              <p className="text-xs text-slate-500">Lotes de vaciado clasificados por tipo de ladrillo, fecha, horno e insumos utilizados.</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center space-x-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
                <Filter className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-semibold text-slate-600">Horno:</span>
                <select
                  value={selectedHornoFilter}
                  onChange={(e) => setSelectedHornoFilter(e.target.value)}
                  className="bg-transparent font-bold text-slate-900 focus:outline-none text-xs"
                >
                  <option value="todos">Todos los Hornos</option>
                  {hornosList.map((h) => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
                <Calendar className="w-3.5 h-3.5 text-slate-500" />
                <span className="font-semibold text-slate-600">Mes:</span>
                <select
                  value={selectedMonthFilter}
                  onChange={(e) => setSelectedMonthFilter(e.target.value)}
                  className="bg-transparent font-bold text-slate-900 focus:outline-none text-xs"
                >
                  <option value="todos">Todos los meses</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>{m}</option>
                  ))}
                </select>
              </div>

              <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1.5 rounded-lg border border-slate-200">
                Registros: {filteredBatches.length}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase text-[11px]">
                  <th className="px-2 py-3 w-8 text-center"></th>
                  <th className="px-2.5 py-3 whitespace-nowrap">Fecha</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">Horno</th>
                  <th className="px-2.5 py-3 whitespace-nowrap">N° Form.</th>
                  <th className="px-2.5 py-3">Responsable</th>
                  <th className="px-2.5 py-3">Tipo de Ladrillo</th>
                  <th className="px-2.5 py-3">Turno</th>
                  <th className="px-2.5 py-3">Insumos & Obs.</th>
                  <th className="px-2.5 py-3 text-right bg-orange-100/70 text-orange-950 font-extrabold whitespace-nowrap">Total Jornada</th>
                  {allowEditOrDelete && (
                    <th className="px-2 py-3 text-center text-slate-500 font-semibold uppercase w-14">Acción</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredBatches.length === 0 ? (
                  <tr>
                    <td colSpan={allowEditOrDelete ? 10 : 9} className="p-6 text-center text-slate-400">
                      No se encontraron vaciados registrados con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredBatches.map((b, index) => {
                    const totalVaciadoJornada = getVaciadoTotalQuantity(b);
                    const rowKey = b.id;
                    const isExpanded = expandedRowKey === rowKey;

                    // Filtrar todos los vaciados realizados en esa misma fecha
                    const vaciadosSameDate = batches.filter(
                      (item) => item.production_date === b.production_date
                    );

                    // Agrupar vaciados por folio o llave única para mostrar "1 Vaciado = Multiples Ladrillos"
                    const groupedVaciados = Object.values(
                      vaciadosSameDate.reduce((acc, curr) => {
                        const key = curr.folio_number || `${curr.horno}-${curr.shift}-${curr.operator_id}`;
                        if (!acc[key]) {
                          acc[key] = {
                            id: curr.id,
                            folio_number: curr.folio_number,
                            horno: curr.horno,
                            shift: curr.shift,
                            operator: curr.operator,
                            status: curr.status,
                            notes: curr.notes,
                            total_quantity: 0,
                            items: []
                          };
                        }
                        acc[key].items.push({
                          brick_type: curr.brick_type,
                          quantity_produced: curr.quantity_produced
                        });
                        acc[key].total_quantity += curr.quantity_produced;
                        return acc;
                      }, {} as Record<string, any>)
                    );

                    const totalProducidoDia = groupedVaciados.reduce((sum, g: any) => sum + g.total_quantity, 0);

                    return (
                      <React.Fragment key={`${b.id}-${index}`}>
                        <tr
                          onClick={() => setExpandedRowKey(isExpanded ? null : rowKey)}
                          className={`cursor-pointer transition-colors select-none ${
                            isExpanded ? "bg-orange-50/80 font-medium border-l-4 border-l-orange-500" : "hover:bg-slate-50"
                          }`}
                        >
                          <td className="px-2 py-2.5 text-center">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedRowKey(isExpanded ? null : rowKey);
                              }}
                              className="p-1 rounded-md text-slate-400 hover:text-orange-600 hover:bg-orange-100/50 transition cursor-pointer"
                              title="Hacer clic para ver detalle por vaciado"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-4 h-4 text-orange-600 font-bold" />
                              ) : (
                                <ChevronRight className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="px-2.5 py-2.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                            <span>{b.production_date}</span>
                          </td>
                          <td className="px-2.5 py-2.5 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-orange-50 border border-orange-200 text-orange-900 font-bold text-[11px] inline-flex items-center space-x-1">
                              <Flame className="w-3 h-3 text-orange-600 shrink-0" />
                              <span>{b.horno || "Horno 1"}</span>
                            </span>
                          </td>
                          <td className="px-2.5 py-2.5 font-mono whitespace-nowrap">
                            {b.folio_number ? (
                              <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-bold text-[11px]">
                                {b.folio_number.replace("FOL-", "")}
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 font-bold text-slate-900">{b.operator?.full_name || "Angel"}</td>
                          <td className="px-2.5 py-2.5 text-slate-800 font-semibold">{b.brick_type?.name}</td>
                          <td className="px-2.5 py-2.5 capitalize text-slate-600 whitespace-nowrap">{b.shift}</td>
                          <td className="px-2.5 py-2.5 max-w-[160px] truncate">
                            {b.notes ? (
                              <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-950 text-[11px] font-medium inline-flex items-center max-w-full">
                                <FlaskConical className="w-3 h-3 text-blue-600 shrink-0 mr-1" />
                                <span className="truncate">{b.notes}</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 italic">—</span>
                            )}
                          </td>
                          <td className="px-2.5 py-2.5 text-right font-mono font-black text-orange-950 bg-orange-50/40 whitespace-nowrap">
                            <span className="inline-flex items-center space-x-1 bg-orange-500/10 text-orange-950 px-2 py-0.5 rounded-md border border-orange-300 font-black">
                              <span>{totalVaciadoJornada.toLocaleString()}</span>
                              <span className="text-[10px] font-semibold text-orange-800">u</span>
                            </span>
                          </td>
                          {allowEditOrDelete && (
                            <td className="px-2 py-2.5 text-center whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDeleteConfirmation(b);
                                }}
                                className="p-1.5 text-xs font-semibold text-red-600 hover:text-white hover:bg-red-600 bg-red-50 rounded-lg transition-all border border-red-200 hover:border-red-600 cursor-pointer inline-flex items-center justify-center shadow-xs"
                                title="Eliminar este registro de vaciado y registrar en auditoría"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>

                        {/* Panel Acordeón Desplegable con Detalle por Número de Vaciado */}
                        {isExpanded && (
                          <tr className="bg-slate-950 text-white animate-in fade-in zoom-in-95 duration-150">
                            <td colSpan={allowEditOrDelete ? 10 : 9} className="p-4 md:p-5 bg-slate-900 border-y-2 border-orange-500 shadow-inner">
                              <div className="space-y-4">
                                {/* Encabezado del Panel de Desglose */}
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                                  <div className="flex items-center space-x-3">
                                    <div className="w-9 h-9 rounded-lg bg-orange-500/20 border border-orange-500/40 flex items-center justify-center text-orange-400 font-bold shrink-0">
                                      <Hash className="w-5 h-5" />
                                    </div>
                                    <div>
                                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                                        <span className="font-extrabold text-white text-sm">
                                          DESGLOSE DE VACIADOS REALIZADOS — FECHA {b.production_date}
                                        </span>
                                        <span className="bg-orange-500/20 text-orange-400 text-[10px] font-mono px-2 py-0.5 rounded border border-orange-500/30">
                                          {groupedVaciados.length} Vaciado{groupedVaciados.length > 1 ? "s" : ""} registrado{groupedVaciados.length > 1 ? "s" : ""} en esta fecha
                                        </span>
                                      </div>
                                      <p className="text-xs text-slate-400 mt-0.5">
                                        Detalle por número de vaciado, lote, insumos de materia prima y operarios a cargo.
                                      </p>
                                    </div>
                                  </div>

                                  <div className="flex items-center space-x-2 bg-slate-800 px-3 py-1.5 rounded-lg border border-slate-700">
                                    <span className="text-slate-400 text-xs font-semibold">Total Producido el Día:</span>
                                    <span className="font-mono text-orange-400 font-black text-sm">
                                      {totalProducidoDia.toLocaleString()} unid.
                                    </span>
                                  </div>
                                </div>

                                {/* Tarjetas por Número de Vaciado */}
                                <div className="grid grid-cols-1 gap-3">
                                  {groupedVaciados.map((gItem: any, idx) => {
                                    const parsed = parseInsumos(gItem.notes);
                                    return (
                                      <div
                                        key={gItem.id}
                                        className="bg-slate-800/90 border border-slate-700/80 rounded-xl p-4 space-y-3 hover:border-orange-500/40 transition shadow-sm"
                                      >
                                        {/* Fila Superior: Vaciado N°, Folio, Horno, Turno, Estado */}
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-700/60 pb-2.5">
                                          <div className="flex items-center space-x-2.5 flex-wrap gap-y-1">
                                            <span className="px-2.5 py-1 rounded bg-orange-600 text-white font-mono font-black text-xs uppercase shadow-xs">
                                              VACIADO N° {idx + 1}
                                            </span>
                                            {gItem.folio_number && (
                                              <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 font-mono font-bold text-xs border border-slate-600">
                                                {gItem.folio_number.replace("FOL-", "")}
                                              </span>
                                            )}
                                            <span className="px-2 py-0.5 rounded bg-orange-950/70 text-orange-300 border border-orange-800/50 text-xs font-bold flex items-center space-x-1">
                                              <Flame className="w-3.5 h-3.5 text-orange-400 mr-1 inline" />
                                              <span>{gItem.horno || "Horno 1"}</span>
                                            </span>
                                            <span className="px-2 py-0.5 rounded bg-slate-700/70 text-slate-300 text-xs font-medium capitalize flex items-center">
                                              <Clock className="w-3 h-3 text-slate-400 mr-1 inline" />
                                              <span>Turno {gItem.shift}</span>
                                            </span>
                                          </div>

                                          <div className="flex items-center space-x-2">
                                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-950 text-emerald-300 border border-emerald-700">
                                              {gItem.status || "TERMINADO"}
                                            </span>
                                            <span className="font-mono font-black text-orange-400 text-sm bg-slate-950 px-3 py-1 rounded-lg border border-slate-700">
                                              {gItem.total_quantity.toLocaleString()} <span className="text-xs font-normal text-slate-400">unid.</span>
                                            </span>
                                            {allowEditOrDelete && (
                                              <button
                                                type="button"
                                                onClick={(e) => {
                                                  e.stopPropagation();
                                                  const targetBatch = batches.find((b) => b.id === gItem.id) || gItem;
                                                  openDeleteConfirmation(targetBatch);
                                                }}
                                                className="px-2.5 py-1 text-xs font-semibold text-red-400 hover:text-white hover:bg-red-600 bg-red-950/60 rounded-lg border border-red-800/80 transition-all cursor-pointer inline-flex items-center space-x-1"
                                                title="Eliminar este vaciado y registrar en auditoría"
                                              >
                                                <Trash2 className="w-3.5 h-3.5" />
                                                <span>Eliminar</span>
                                              </button>
                                            )}
                                          </div>
                                        </div>

                                        {/* Información de Maestro y Ladrillo */}
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                                          <div className="flex items-center space-x-2.5 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                                            <User className="w-4 h-4 text-orange-400 shrink-0" />
                                            <div>
                                              <span className="text-slate-400 text-[10px] block font-semibold">MAESTRO MOLDEADOR / OPERARIO</span>
                                              <span className="font-bold text-white text-xs">{gItem.operator?.full_name || "Angel (Maestro Moldeador)"}</span>
                                            </div>
                                          </div>

                                          <div className="flex items-start space-x-2.5 bg-slate-900/60 p-2.5 rounded-lg border border-slate-800">
                                            <Layers className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                                            <div className="flex-1">
                                              <span className="text-slate-400 text-[10px] block font-semibold mb-1">TIPOS DE LADRILLO MOLDEADOS</span>
                                              <div className="space-y-1">
                                                {gItem.items.map((it: any, i: number) => (
                                                  <div key={i} className="flex items-center justify-between bg-slate-950/50 px-2 py-1 rounded border border-slate-800/50">
                                                    <span className="font-bold text-white text-[11px]">{it.brick_type?.name || "Ladrillo"}</span>
                                                    <span className="font-mono text-orange-300 font-bold text-[11px]">{it.quantity_produced.toLocaleString()} unid.</span>
                                                  </div>
                                                ))}
                                              </div>
                                            </div>
                                          </div>
                                        </div>

                                        {/* Insumos & Mezcla consumidos en este vaciado */}
                                        <div className="bg-slate-900/80 p-3 rounded-lg border border-slate-800 space-y-2">
                                          <span className="text-[11px] font-bold text-orange-300 uppercase tracking-wider flex items-center space-x-1.5">
                                            <FlaskConical className="w-3.5 h-3.5 text-orange-400 mr-1 inline" />
                                            <span>Insumos & Mezcla Utilizada para este Vaciado:</span>
                                          </span>

                                          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 text-xs">
                                            <div className="bg-slate-800 p-2 rounded border border-slate-700 text-center">
                                              <span className="text-[10px] text-slate-400 block">Arcilla</span>
                                              <span className="font-mono font-bold text-amber-300">{parsed.arcillaM3}</span>
                                            </div>
                                            <div className="bg-slate-800 p-2 rounded border border-slate-700 text-center">
                                              <span className="text-[10px] text-slate-400 block">Agua</span>
                                              <span className="font-mono font-bold text-cyan-300">{parsed.aguaLitros}</span>
                                            </div>
                                            <div className="bg-slate-800 p-2 rounded border border-slate-700 text-center">
                                              <span className="text-[10px] text-slate-400 block">Combustible</span>
                                              <span className="font-mono font-bold text-orange-300">{parsed.combustibleKg}</span>
                                            </div>
                                            <div className="bg-slate-800 p-2 rounded border border-slate-700 text-center">
                                              <span className="text-[10px] text-slate-400 block">Aserrín</span>
                                              <span className="font-mono font-bold text-emerald-300">{parsed.aserrinKg}</span>
                                            </div>
                                            <div className="bg-slate-800 p-2 rounded border border-slate-700 text-center">
                                              <span className="text-[10px] text-slate-400 block">Aditivos</span>
                                              <span className="font-mono font-bold text-purple-300">{parsed.aditivosKg}</span>
                                            </div>
                                          </div>
                                        </div>

                                        {/* Observaciones */}
                                        {parsed.userNotes && (
                                          <div className="text-xs bg-slate-900/40 p-2.5 rounded-lg border border-slate-800 text-slate-300">
                                            <span className="font-bold text-slate-400 mr-1">Observaciones / Novedades:</span>
                                            <span>{parsed.userNotes}</span>
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal Registrar Producción Diaria (Ingreso Múltiple de Una Sola Vez con Insumos Estructurados) */}
      {isBatchModalOpen && (
        <div className="w-full flex-1 bg-white flex flex-col print:hidden">
          <div className="bg-white w-full flex-1 animate-in fade-in duration-150 flex flex-col">
            <div className="sticky top-16 z-10 px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white shrink-0">
              <div>
                <h3 className="font-bold text-sm flex items-center space-x-2">
                  <PackageCheck className="w-5 h-5 text-orange-400" />
                  <span>Registrar Producción Completa del Día & Insumos</span>
                </h3>
                <p className="text-[11px] text-slate-300">Ingresa la cantidad producida de cada tipo de ladrillo y los insumos utilizados</p>
              </div>
              <button onClick={() => setIsBatchModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBatch(onSubmitBatch)} className="p-5 sm:p-6 space-y-5 text-xs overflow-y-auto flex-1 max-w-6xl mx-auto w-full">
              <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-center space-x-2.5">
                <FileText className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  📋 <strong>Planilla de Control Diario:</strong> Este formulario contiene exactamente las mismas secciones y campos que la <strong>Hoja de Control Físico de Planta</strong>.
                </span>
              </div>

              {/* Cabecera / Encabezado de la Jornada */}
              <div className="border border-slate-200 rounded-xl p-4 sm:p-5 bg-slate-50/80 space-y-4 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
                  <div className="flex items-center space-x-2">
                    <Flame className="w-4 h-4 text-orange-600" />
                    <span className="font-bold text-slate-800 text-xs uppercase tracking-wide">Datos de Vaciado & Control de Turno</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <span className="text-[10px] uppercase font-bold text-slate-500">N° Folio / Control:</span>
                    <span className="font-mono font-black text-sm bg-white px-2.5 py-0.5 rounded-md border border-slate-300 text-slate-800">
                      {store.getNextFolioNumber()}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block font-semibold text-slate-700">Fecha de Vaciado *</label>
                      <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded shrink-0">🔒 Inalterable</span>
                    </div>
                    <input
                      {...registerBatch("productionDate")}
                      readOnly
                      tabIndex={-1}
                      type="date"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-bold text-slate-700 bg-slate-100 cursor-not-allowed select-none"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Hora de Vaciado</label>
                    <input
                      {...registerBatch("horaVaciado")}
                      type="time"
                      tabIndex={1}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Horno Asignado / Destino *</label>
                    <select
                      {...registerBatch("horno")}
                      ref={(e) => {
                        registerBatch("horno").ref(e);
                        firstInputRef.current = e as HTMLElement | null;
                      }}
                      tabIndex={2}
                      className="w-full px-3 py-2 border border-orange-300 rounded-lg text-sm font-bold bg-orange-50/50 text-orange-950 focus:ring-2 focus:ring-orange-500 focus:border-orange-500 cursor-pointer"
                    >
                      <option value="Horno 1">🔥 Horno 1</option>
                      <option value="Horno 2">🔥 Horno 2</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Turno de Trabajo *</label>
                    <select
                      {...registerBatch("shift")}
                      tabIndex={3}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500 cursor-pointer"
                    >
                      <option value="mañana">Mañana</option>
                      <option value="tarde">Tarde</option>
                      <option value="extra">Extra</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Estado de Etapa</label>
                    <select
                      {...registerBatch("status")}
                      tabIndex={4}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500 cursor-pointer"
                    >
                      <option value="terminado">Terminado (Vaciado Completado)</option>
                      <option value="en_proceso">En proceso (Moldeo en curso)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">N° Folio Asignado</label>
                    <input
                      {...folioRegister}
                      readOnly
                      type="text"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono font-bold text-slate-600 bg-slate-100 cursor-not-allowed select-none"
                    />
                  </div>
                </div>
              </div>

              {/* 1. Responsable & 2. Sector Asignado */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="border border-slate-300 rounded-xl p-3.5 bg-white shadow-xs">
                  <label className="block font-bold text-slate-800 uppercase text-xs mb-1.5 flex items-center">
                    <span className="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] mr-2">1</span>
                    <span>1. Responsable:</span>
                  </label>
                  <select
                    {...registerBatch("operatorId")}
                    tabIndex={5}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500 font-medium"
                  >
                    <option value="">-- Seleccionar Maestro / Operario Responsable --</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} {e.position ? `(${e.position})` : ""}
                      </option>
                    ))}
                  </select>
                  {batchErrors.operatorId && <p className="text-red-500 mt-1 text-[11px]">{batchErrors.operatorId.message}</p>}
                </div>

                <div className="border border-slate-300 rounded-xl p-3.5 bg-white shadow-xs">
                  <label className="block font-bold text-slate-800 uppercase text-xs mb-1.5 flex items-center">
                    <span className="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] mr-2">2</span>
                    <span>2. Sector Asignado:</span>
                  </label>
                  <input
                    {...registerBatch("sectorAsignado")}
                    type="text"
                    placeholder="Ej. Patio 1, Cancha A, Nave 2..."
                    tabIndex={6}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                  />
                </div>
              </div>

              {/* 3. Insumos & Mezcla Utilizada */}
              <div className="border border-slate-300 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-slate-800 uppercase text-xs flex items-center">
                    <span className="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] mr-2">3</span>
                    <FlaskConical className="w-4 h-4 text-orange-600 mr-1.5" />
                    <span>3. Insumos & Mezcla Utilizada:</span>
                  </label>
                  <span className="text-[10px] font-bold text-orange-800 bg-orange-100 px-2 py-0.5 rounded-full">Consumo de Materia Prima</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs bg-white p-3.5 rounded-xl border border-slate-200">
                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1.5 truncate">• Arcilla / Tierra</label>
                    <div className="flex items-stretch rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500 bg-white">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        tabIndex={7}
                        value={insumos.arcillaM3}
                        onChange={(e) => setInsumos((prev) => ({ ...prev, arcillaM3: Number(e.target.value) }))}
                        className="w-full min-w-0 px-2.5 py-2 text-sm font-mono font-bold bg-white text-right outline-none"
                      />
                      <span className="px-2.5 py-2 bg-slate-100 border-l border-slate-200 text-[11px] text-slate-600 font-bold flex items-center shrink-0">m³</span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1.5 truncate">• Agua</label>
                    <div className="flex items-stretch rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500 bg-white">
                      <input
                        type="number"
                        step="10"
                        min="0"
                        tabIndex={8}
                        value={insumos.aguaLitros}
                        onChange={(e) => setInsumos((prev) => ({ ...prev, aguaLitros: Number(e.target.value) }))}
                        className="w-full min-w-0 px-2.5 py-2 text-sm font-mono font-bold bg-white text-right outline-none"
                      />
                      <span className="px-2.5 py-2 bg-slate-100 border-l border-slate-200 text-[11px] text-slate-600 font-bold flex items-center shrink-0">Litros</span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1.5 truncate">• Leña / Combustible</label>
                    <div className="flex items-stretch rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500 bg-white">
                      <input
                        type="number"
                        step="5"
                        min="0"
                        tabIndex={9}
                        value={insumos.combustibleKg}
                        onChange={(e) => setInsumos((prev) => ({ ...prev, combustibleKg: Number(e.target.value) }))}
                        className="w-full min-w-0 px-2.5 py-2 text-sm font-mono font-bold bg-white text-right outline-none"
                      />
                      <span className="px-2.5 py-2 bg-slate-100 border-l border-slate-200 text-[11px] text-slate-600 font-bold flex items-center shrink-0">kg</span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1.5 truncate">• Aserrín / Bagazo</label>
                    <div className="flex items-stretch rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500 bg-white">
                      <input
                        type="number"
                        step="5"
                        min="0"
                        tabIndex={10}
                        value={insumos.aserrinKg}
                        onChange={(e) => setInsumos((prev) => ({ ...prev, aserrinKg: Number(e.target.value) }))}
                        className="w-full min-w-0 px-2.5 py-2 text-sm font-mono font-bold bg-white text-right outline-none"
                      />
                      <span className="px-2.5 py-2 bg-slate-100 border-l border-slate-200 text-[11px] text-slate-600 font-bold flex items-center shrink-0">kg</span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <label className="block font-semibold text-slate-700 mb-1.5 truncate">• Aditivos / Otros</label>
                    <div className="flex items-stretch rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500 bg-white">
                      <input
                        type="number"
                        step="1"
                        min="0"
                        tabIndex={11}
                        value={insumos.aditivosKg}
                        onChange={(e) => setInsumos((prev) => ({ ...prev, aditivosKg: Number(e.target.value) }))}
                        className="w-full min-w-0 px-2.5 py-2 text-sm font-mono font-bold bg-white text-right outline-none"
                      />
                      <span className="px-2.5 py-2 bg-slate-100 border-l border-slate-200 text-[11px] text-slate-600 font-bold flex items-center shrink-0">kg</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 4. Detalle de Producción por Tipo de Ladrillo */}
              <div className="border border-slate-300 rounded-xl overflow-hidden shadow-xs">
                <div className="bg-slate-100 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <label className="font-bold text-slate-800 text-xs uppercase flex items-center">
                    <span className="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] mr-2">4</span>
                    <span>4. Detalle de Producción por Tipo de Ladrillo:</span>
                  </label>
                  <span className="text-[11px] text-slate-600 font-semibold">Total Tipos: {brickTypes.length}</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 p-3.5 bg-slate-50/50">
                  {brickTypes.map((bt, index) => (
                    <div key={bt.id} className="p-3 bg-white rounded-xl border border-slate-200 flex items-center justify-between hover:border-orange-300 transition gap-3 shadow-2xs">
                      <div className="flex-1 min-w-0">
                        <span className="font-bold text-slate-900 text-xs block truncate">{bt.name}</span>
                        <span className="text-[11px] text-slate-500 truncate block">
                          Dimensiones: <strong>{bt.dimensions || "Estándar"}</strong> {bt.weight_kg ? `• Peso: ${bt.weight_kg} kg` : ""}
                        </span>
                      </div>

                      <div className="w-36 flex items-stretch rounded-lg border border-slate-300 overflow-hidden focus-within:ring-2 focus-within:ring-orange-500 bg-white shrink-0">
                        <input
                          type="number"
                          step="1"
                          min="0"
                          tabIndex={12 + index}
                          value={brickQuantities[bt.id] === 0 ? "" : brickQuantities[bt.id]}
                          onChange={(e) => handleQuantityChange(bt.id, e.target.value)}
                          placeholder="0"
                          className="w-full min-w-0 px-2.5 py-1.5 text-sm font-mono font-bold text-right text-slate-900 outline-none"
                        />
                        <span className="px-2 py-1.5 bg-slate-100 border-l border-slate-200 text-[11px] font-semibold text-slate-600 flex items-center shrink-0">unid.</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Total general acumulado en vivo */}
                <div className="bg-orange-50 px-4 py-3 border-t border-orange-200 flex items-center justify-between text-orange-950 font-bold">
                  <span>TOTAL PRODUCCIÓN DE LA JORNADA:</span>
                  <span className="font-mono text-base text-orange-700 font-extrabold">
                    {totalDayQuantity.toLocaleString()} unidades
                  </span>
                </div>
              </div>

              {/* 5. Observaciones */}
              <div className="border border-slate-300 rounded-xl p-3.5 bg-white shadow-xs">
                <label className="block font-bold text-slate-800 uppercase text-xs mb-1.5 flex items-center">
                  <span className="w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center text-[10px] mr-2">5</span>
                  <span>5. Observaciones:</span>
                </label>
                <textarea
                  {...registerBatch("notes")}
                  tabIndex={12 + brickTypes.length}
                  rows={2}
                  placeholder="Detalles sobre clima, patio asignado, fallas mecánicas o novedades técnicas del turno..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                />
              </div>

              {/* 6. Si no hubo producción, ¿qué fue lo que se hizo? Detallar */}
              <div className="border border-amber-300 rounded-xl p-3.5 bg-amber-50/40 shadow-xs">
                <label className="block font-bold text-slate-800 uppercase text-xs mb-1.5 flex items-center">
                  <span className="w-5 h-5 rounded-full bg-amber-600 text-white flex items-center justify-center text-[10px] mr-2">6</span>
                  <span>6. Si no hubo producción, ¿qué fue lo que se hizo? Detallar:</span>
                </label>
                <textarea
                  value={noProductionReason}
                  onChange={(e) => setNoProductionReason(e.target.value)}
                  tabIndex={13 + brickTypes.length}
                  rows={2}
                  placeholder="Si la cantidad producida es 0, especifica aquí la causa o tarea realizada (mantenimiento de hornos, preparación de canchas, acopio de leña, lluvia, etc.)..."
                  className="w-full px-3 py-2 border border-amber-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                />
                <p className="text-[10px] text-amber-800 mt-1">
                  ℹ️ Si no hubo producción de ladrillos durante el día, completa este campo para justificar la jornada laboral en la planilla.
                </p>
              </div>

              {/* Firmas de Control */}
              <div className="border border-slate-300 rounded-xl p-4 bg-slate-50/70 space-y-3">
                <div className="flex items-center space-x-2 pb-2 border-b border-slate-200">
                  <CheckCircle className="w-4 h-4 text-slate-700" />
                  <span className="font-bold text-slate-800 text-xs uppercase tracking-wide">Firmas de Control & Responsables</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  {/* Maestro Responsable */}
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <span className="block font-bold text-slate-800 uppercase text-[10px] mb-1">Firma Maestro Responsable</span>
                    <span className="text-[10px] text-slate-500 block mb-2">Operario de Vaciado</span>
                    <div className="px-2.5 py-1.5 bg-slate-100 rounded border border-slate-200 font-semibold text-slate-700 truncate">
                      {selectedOperatorName}
                    </div>
                  </div>

                  {/* Supervisor Planta */}
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <span className="block font-bold text-slate-800 uppercase text-[10px] mb-1">Firma Supervisor Planta</span>
                    <span className="text-[10px] text-slate-500 block mb-2">Control de Calidad</span>
                    <input
                      type="text"
                      tabIndex={14 + brickTypes.length}
                      value={supervisorName}
                      onChange={(e) => setSupervisorName(e.target.value)}
                      placeholder="Nombre del Supervisor..."
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs font-medium focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>

                  {/* Digitador Oficina */}
                  <div className="bg-white p-3 rounded-lg border border-slate-200">
                    <span className="block font-bold text-slate-800 uppercase text-[10px] mb-1">Firma Digitador Oficina</span>
                    <span className="text-[10px] text-slate-500 block mb-2">Ingreso a Sistema ERP</span>
                    <input
                      type="text"
                      tabIndex={15 + brickTypes.length}
                      value={digitadorName}
                      onChange={(e) => setDigitadorName(e.target.value)}
                      placeholder="Nombre del Digitador..."
                      className="w-full px-2.5 py-1.5 border border-slate-300 rounded text-xs font-medium focus:ring-2 focus:ring-orange-500 focus:border-orange-500"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 flex justify-end space-x-3 shrink-0">
                <button
                  type="button"
                  tabIndex={17 + brickTypes.length}
                  onClick={() => setIsBatchModalOpen(false)}
                  className="px-4 py-2 text-slate-600 hover:text-slate-800 font-medium cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  tabIndex={16 + brickTypes.length}
                  className="px-6 py-2 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-lg shadow-md cursor-pointer text-xs"
                >
                  Guardar Producción & Insumos del Día
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal / Vista de Impresión de Hoja Físico de Planta */}
      {isPrintModalOpen && (
        <div className="printable-modal-overlay w-full flex-1 bg-white flex flex-col print:p-0 print:static print:bg-white">
          <div className="printable-modal-card bg-white w-full flex-1 flex flex-col print:static print:shadow-none print:border-none print:max-w-none print:w-full print:h-auto print:max-h-none print:overflow-visible">
            {/* Cabecera del modal para pantalla */}
            <div className="sticky top-16 z-10 px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white shrink-0 print:hidden">
              <div className="flex items-center space-x-2">
                <FileSpreadsheet className="w-5 h-5 text-orange-400" />
                <h3 className="font-bold text-sm">Vista Previa - Hoja de Control Físico de Planta</h3>
              </div>
              <div className="flex items-center space-x-3">
                <button
                  onClick={handlePrintPhysicalSheet}
                  className="flex items-center space-x-1.5 bg-orange-600 hover:bg-orange-500 text-white px-4 py-1.5 rounded-lg text-xs font-bold shadow-sm transition cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>Imprimir / Descargar PDF</span>
                </button>
                <button onClick={() => setIsPrintModalOpen(false)} className="text-slate-400 hover:text-white cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Documento Físico Imprimible */}
            <div className="printable-sheet p-8 space-y-6 text-slate-900 bg-white font-sans text-xs overflow-y-auto flex-1 print:p-3 print:space-y-3 print:text-black print:overflow-visible">
              {/* Encabezado oficial */}
              <div className="border-b-2 border-slate-900 pb-4 flex items-start justify-between">
                <div>
                  <h1 className="font-black text-xl text-slate-900 uppercase tracking-tight">INCEGUA S.R.L.</h1>
                  <p className="text-xs font-semibold text-slate-600 uppercase">Sistema de Operaciones & Producción en Planta</p>
                  <p className="text-[11px] text-slate-500">Planilla de Control Diario de Vaciado & Consumo de Insumos</p>
                </div>
                <div className="text-right border border-slate-900 p-2.5 rounded-lg bg-slate-50">
                  <span className="block text-[10px] font-bold uppercase text-slate-500">N° Folio / Control</span>
                  <span className="font-mono font-bold text-base text-slate-900">{store.getNextFolioNumber()}</span>
                </div>
              </div>

              {/* Formulario en blanco con campos de control */}
              <div className="grid grid-cols-4 gap-4 border border-slate-300 rounded-lg p-4 bg-slate-50/50 print:break-inside-avoid">
                <div>
                  <span className="block font-bold text-slate-700 text-[11px]">Fecha de Vaciado:</span>
                  <span className="block mt-2 border-b border-dashed border-slate-400 pb-1 text-slate-500 font-mono">______ / ______ / 2026</span>
                </div>
                <div>
                  <span className="block font-bold text-slate-700 text-[11px]">Hora de Vaciado:</span>
                  <span className="block mt-2 border-b border-dashed border-slate-400 pb-1 text-slate-500 font-mono">____ : ____ hrs</span>
                </div>
                <div>
                  <span className="block font-bold text-slate-700 text-[11px]">Horno Asignado / Destino:</span>
                  <span className="block mt-2 font-medium text-slate-800 font-bold">[  ] Horno 1   [  ] Horno 2</span>
                </div>
                <div>
                  <span className="block font-bold text-slate-700 text-[11px]">Turno de Trabajo:</span>
                  <span className="block mt-2 font-medium text-slate-600">[  ] Mañana   [  ] Tarde   [  ] Extra</span>
                </div>
              </div>

              {/* Sección principal de datos */}
              <div className="space-y-4 print:space-y-2 border border-slate-300 rounded-lg p-4 print:p-2">
                <div className="grid grid-cols-2 gap-4 print:break-inside-avoid">
                  <div>
                    <label className="block font-bold text-slate-800 uppercase text-[11px] mb-1">1. Responsable:</label>
                    <div className="border border-slate-400 h-9 rounded px-3 flex items-center text-slate-400">
                      ______________________________________________________
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-800 uppercase text-[11px] mb-1">2. Sector Asignado:</label>
                    <div className="border border-slate-400 h-9 rounded px-3 flex items-center text-slate-400">
                      ______________________________________________________
                    </div>
                  </div>
                </div>

                {/* Registro de Insumos y Mezcla en la planilla física */}
                <div className="print:break-inside-avoid">
                  <label className="block font-bold text-slate-800 uppercase text-[11px] mb-1">3. Insumos & Mezcla Utilizada:</label>
                  <div className="border border-slate-400 p-2.5 rounded text-slate-700 text-[11px] bg-slate-50">
                    <div className="grid grid-cols-2 gap-2">
                      <div>• Arcilla / Tierra (m³): <strong>_________________</strong></div>
                      <div>• Agua (Litros): <strong>_________________</strong></div>
                      <div>• Leña / Combustible (kg): <strong>_________________</strong></div>
                      <div>• Aserrín / Bagazo (kg): <strong>_________________</strong></div>
                      <div className="col-span-2">• Aditivos / Otros (kg): <strong>_________________</strong></div>
                    </div>
                  </div>
                </div>



                {/* Tabla de vaciado por tipo de ladrillo */}
                <div className="mt-4">
                  <label className="block font-bold text-slate-800 uppercase text-[11px] mb-2">4. Detalle de Producción por Tipo de Ladrillo:</label>
                  <table className="w-full border border-slate-400 text-left">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-400 text-slate-700 font-bold">
                        <th className="p-2 print:py-1 print:px-2 border-r border-slate-400">Tipo de Ladrillo</th>
                        <th className="p-2 print:py-1 print:px-2 border-r border-slate-400">Dimensiones</th>
                        <th className="p-2 print:py-1 print:px-2 text-right">Cantidad Producida (Unidades)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {brickTypes.map((bt) => (
                        <tr key={bt.id} className="border-b border-slate-300 print:break-inside-avoid">
                          <td className="p-2 print:py-1 print:px-2 font-bold border-r border-slate-300">{bt.name}</td>
                          <td className="p-2 print:py-1 print:px-2 border-r border-slate-300">{bt.dimensions || "Estándar"}</td>
                          <td className="p-2 print:py-1 print:px-2 text-right font-mono text-slate-400">_________________ unid.</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="print:break-inside-avoid mt-3">
                  <label className="block font-bold text-slate-800 uppercase text-[11px] mb-1">5. Observaciones:</label>
                  <div className="border border-slate-400 h-14 rounded p-2 text-slate-400">
                    ____________________________________________________________________________________________________
                  </div>
                </div>

                <div className="print:break-inside-avoid mt-3">
                  <label className="block font-bold text-slate-800 uppercase text-[11px] mb-1">
                    6. Si no hubo producción, ¿qué fue lo que se hizo? Detallar:
                  </label>
                  <div className="border border-slate-400 h-14 rounded p-2 text-slate-400">
                    ____________________________________________________________________________________________________
                  </div>
                </div>
              </div>

              {/* Firmas de Control */}
              <div className="pt-10 print:pt-6 grid grid-cols-3 gap-6 text-center text-[10px] print:break-inside-avoid">
                <div className="border-t border-slate-900 pt-2">
                  <span className="block font-bold text-slate-800 uppercase">Firma Maestro Responsable</span>
                  <span className="text-slate-500">Operario de Vaciado</span>
                </div>
                <div className="border-t border-slate-900 pt-2">
                  <span className="block font-bold text-slate-800 uppercase">Firma Supervisor Planta</span>
                  <span className="text-slate-500">Control de Calidad</span>
                </div>
                <div className="border-t border-slate-900 pt-2">
                  <span className="block font-bold text-slate-900 uppercase">Firma Digitador Oficina</span>
                  <span className="text-slate-500">Ingreso a Sistema ERP</span>
                </div>
              </div>
            </div>

            {/* Pie del modal */}
            <div className="px-6 py-3 bg-slate-100 border-t border-slate-200 flex justify-end print:hidden">
              <button
                onClick={() => setIsPrintModalOpen(false)}
                className="px-4 py-1.5 bg-slate-800 text-white font-semibold rounded-lg text-xs cursor-pointer"
              >
                Cerrar Vista Previa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Confirmación de Eliminación con Auditoría Inmutable */}
      {isDeleteModalOpen && batchToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-red-200 overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Header del modal */}
            <div className="p-6 bg-red-50 border-b border-red-100 flex items-start space-x-4">
              <div className="w-12 h-12 rounded-full bg-red-100 border border-red-200 flex items-center justify-center text-red-600 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">Confirmar Eliminación de Vaciado</h3>
                <p className="text-xs text-red-700 mt-1 font-medium">
                  ¿Estás seguro de eliminar este parte de vaciado? Esta acción descontará las unidades del stock y quedará registrada en el sistema de auditoría.
                </p>
              </div>
            </div>

            {/* Detalles del vaciado a eliminar */}
            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Fecha:</span>
                  <span className="font-bold text-slate-900 font-mono">{batchToDelete.production_date}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Horno:</span>
                  <span className="font-bold text-orange-700">{batchToDelete.horno || "Horno 1"}</span>
                </div>
                {batchToDelete.folio_number && (
                  <div className="flex justify-between">
                    <span className="text-slate-500 font-medium">N° Formulario:</span>
                    <span className="font-bold text-slate-800 font-mono">{batchToDelete.folio_number.replace("FOL-", "")}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Tipo de Ladrillo:</span>
                  <span className="font-bold text-slate-900">{batchToDelete.brick_type?.name || "Ladrillo"}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Cantidad Producida:</span>
                  <span className="font-bold text-red-700 font-mono text-sm">
                    {batchToDelete.quantity_produced?.toLocaleString()} unid.
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500 font-medium">Responsable:</span>
                  <span className="font-semibold text-slate-800">{batchToDelete.operator?.full_name || "Angel"}</span>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-lg border border-amber-200 text-amber-900 text-[11px] flex items-center space-x-2">
                <span className="font-bold">🛡️ Auditoría:</span>
                <span>Se registrará un evento inmutable con severidad ALTA vinculado a tu usuario actual.</span>
              </div>
            </div>

            {/* Acciones */}
            <div className="px-6 py-4 bg-slate-100 border-t border-slate-200 flex items-center justify-end space-x-3">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setBatchToDelete(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteBatch}
                className="px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors shadow-sm inline-flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-4 h-4" />
                <span>{isDeleting ? "Eliminando..." : "Sí, Eliminar Registro"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
