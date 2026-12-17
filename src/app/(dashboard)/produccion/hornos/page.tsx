"use client";

import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { store } from "@/lib/store";
import {
  HornoCycle,
  HornoStatus,
  BrickType,
  Employee,
  InventoryStock,
  InventoryMovement,
  Order,
} from "@/types/database.types";
import { getTodayDateString } from "@/lib/dates";
import { getCurrentUserSession } from "@/actions/auth";
import React, { useEffect, useState, useMemo } from "react";
import {
  Flame,
  FlameKindling,
  Thermometer,
  Layers,
  Clock,
  CheckCircle2,
  TrendingUp,
  Sparkles,
  Warehouse,
  AlertTriangle,
  History,
  ArrowDownCircle,
  ArrowUpCircle,
  Pencil,
  Trash2,
  X,
} from "lucide-react";

const HORNO_CONFIGS = [
  {
    name: "Horno 1",
    capacity: 30000,
    type: "Horno de Tiro Invertido / Gas y Biomasa",
    cardClass: "bg-gradient-to-b from-orange-50/80 to-white border-orange-300 shadow-sm",
    headerClass: "bg-orange-100/50 border-orange-200/70",
    accentBarClass: "bg-orange-500",
    titleClass: "text-orange-900",
  },
  {
    name: "Horno 2",
    capacity: 28000,
    type: "Horno Tipo Hoffman Continuo",
    cardClass: "bg-gradient-to-b from-blue-50/80 to-white border-blue-300 shadow-sm",
    headerClass: "bg-blue-100/50 border-blue-200/70",
    accentBarClass: "bg-blue-500",
    titleClass: "text-blue-900",
  },
  {
    name: "Horno 3",
    capacity: 28000,
    type: "Horno de Cocción Industrial",
    cardClass: "bg-gradient-to-b from-emerald-50/80 to-white border-emerald-300 shadow-sm",
    headerClass: "bg-emerald-100/50 border-emerald-200/70",
    accentBarClass: "bg-emerald-500",
    titleClass: "text-emerald-900",
  },
  {
    name: "Horno 4",
    capacity: 28000,
    type: "Horno de Cocción Industrial",
    cardClass: "bg-gradient-to-b from-purple-50/80 to-white border-purple-300 shadow-sm",
    headerClass: "bg-purple-100/50 border-purple-200/70",
    accentBarClass: "bg-purple-500",
    titleClass: "text-purple-900",
  },
  {
    name: "Horno 5",
    capacity: 25000,
    type: "Horno de Cámara / Biomasa",
    cardClass: "bg-gradient-to-b from-rose-50/80 to-white border-rose-300 shadow-sm",
    headerClass: "bg-rose-100/50 border-rose-200/70",
    accentBarClass: "bg-rose-500",
    titleClass: "text-rose-900",
  },
  {
    name: "Horno 6",
    capacity: 25000,
    type: "Horno de Cámara / Biomasa",
    cardClass: "bg-gradient-to-b from-cyan-50/80 to-white border-cyan-300 shadow-sm",
    headerClass: "bg-cyan-100/50 border-cyan-200/70",
    accentBarClass: "bg-cyan-500",
    titleClass: "text-cyan-900",
  },
];

type CardTab = "enhorne" | "deshorne";

interface HornoCardFormState {
  tab: CardTab;
  fecha: string;
  brickTypeId: string;
  cantidadEnhorne: string;
  cantidadPrimera: string;
  cantidadMerma: string;
  error: string | null;
  success: string | null;
}

export default function HornosPage() {
  const [cycles, setCycles] = useState<HornoCycle[]>([]);
  const [brickTypes, setBrickTypes] = useState<BrickType[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stock, setStock] = useState<InventoryStock[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [attendedOrderItems, setAttendedOrderItems] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("erp_horno_attended_order_items");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [hornoAssignments, setHornoAssignments] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const saved = localStorage.getItem("erp_horno_order_assignments");
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [selectedHornoByItem, setSelectedHornoByItem] = useState<Record<string, string>>({});
  const [currentUser, setCurrentUser] = useState<{ id?: string; name?: string }>({});

  // Filtros de tabla inferior
  const [selectedHornoFilter, setSelectedHornoFilter] = useState<string>("todos");
  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>("todos");
  const [editingRecord, setEditingRecord] = useState<{
    id: string;
    folio: string;
    horno_number: string;
    fecha: string;
    brick_type_id: string;
    cantidad: number;
    cantidad_merma: number;
    status: HornoStatus;
  } | null>(null);

  const today = getTodayDateString();

  // Estado independiente del formulario compacto para cada uno de los 6 hornos
  const [cardForms, setCardForms] = useState<Record<string, HornoCardFormState>>(() => {
    const initial: Record<string, HornoCardFormState> = {};
    HORNO_CONFIGS.forEach((h) => {
      initial[h.name] = {
        tab: "deshorne",
        fecha: getTodayDateString(),
        brickTypeId: "",
        cantidadEnhorne: "",
        cantidadPrimera: "",
        cantidadMerma: "0",
        error: null,
        success: null,
      };
    });
    return initial;
  });

  const loadData = () => {
    setCycles(store.getHornoCycles());
    const allBricks = store.getBrickTypes();
    const bricks = allBricks.filter((b) => b.active);
    const availableBricks = bricks.length > 0 ? bricks : allBricks;
    setBrickTypes(availableBricks);
    setStock(store.getInventoryStock());
    setMovements(store.getInventoryMovements());
    setEmployees(store.getEmployees().filter((e) => e.active));
    setOrders(store.getOrders());

    const defaultBrickId = availableBricks[0]?.id || "";
    if (defaultBrickId) {
      setCardForms((prev) => {
        const next = { ...prev };
        HORNO_CONFIGS.forEach((h) => {
          if (!next[h.name]?.brickTypeId) {
            next[h.name] = { ...next[h.name], brickTypeId: defaultBrickId };
          }
        });
        return next;
      });
    }
  };

  useEffect(() => {
    loadData();
    getCurrentUserSession()
      .then((session) => {
        if (session?.user) {
          setCurrentUser({
            id: session.user.id,
            name: session.user.fullName || session.user.email || "Usuario",
          });
        }
      })
      .catch(() => {});

    const events = [
      "erp_sync_completed",
      "erp_batches_updated",
      "erp_inventory_updated",
      "erp_brick_types_updated",
      "erp_orders_updated",
    ];
    const handleStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "erp_brick_types" || e.key === "erp_inventory_stock" || e.key === "erp_horno_cycles") {
        loadData();
      }
    };
    const handleFocus = () => loadData();

    events.forEach((ev) => window.addEventListener(ev, loadData));
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocus);
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, loadData));
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const getPatioStock = (brickTypeId: string, stockList: InventoryStock[] = stock) => {
    const sourceStock = stockList.length > 0 ? stockList : store.getInventoryStock();
    const targetBrick = brickTypes.find((b) => b.id === brickTypeId);
    const normalizedTargetName = targetBrick?.name?.trim().toLowerCase();

    return sourceStock
      .filter((s) => {
        if (s.location !== "patio_secado") return false;
        if (s.brick_type_id === brickTypeId) return true;
        if (normalizedTargetName && s.brick_type?.name) {
          return s.brick_type.name.trim().toLowerCase() === normalizedTargetName;
        }
        return false;
      })
      .reduce((sum, s) => sum + (s.quantity || 0), 0);
  };

  const getCycleBrickSummary = (cycle: HornoCycle) => {
    if (cycle.items && cycle.items.length > 0) {
      return cycle.items
        .map((it) => {
          const bt = brickTypes.find((b) => b.id === it.brick_type_id);
          return bt?.name || it.brick_name || "Producto";
        })
        .join(" + ");
    }
    const bt = brickTypes.find((b) => b.id === cycle.brick_type_id);
    return bt?.name || cycle.brick_type?.name || "Producto sin especificar";
  };

  // Estado acumulado en proceso por cada uno de los 6 hornos
  const hornoData = useMemo(() => {
    return HORNO_CONFIGS.map((config) => {
      const activeCycles = cycles.filter(
        (c) => c.horno_number === config.name && c.status !== "finalizado"
      );

      const byBrickMap = new Map<string, { brickTypeId: string; brickName: string; quantity: number }>();
      activeCycles.forEach((c) => {
        if (c.items && c.items.length > 0) {
          c.items.forEach((it) => {
            if ((it.cantidad_ingreso || 0) <= 0) return;
            const bt = brickTypes.find((b) => b.id === it.brick_type_id);
            const prev = byBrickMap.get(it.brick_type_id);
            byBrickMap.set(it.brick_type_id, {
              brickTypeId: it.brick_type_id,
              brickName: bt?.name || it.brick_name || "Producto",
              quantity: (prev?.quantity || 0) + (it.cantidad_ingreso || 0),
            });
          });
        } else if (c.brick_type_id && (c.cantidad_ingreso || 0) > 0) {
          const bt = brickTypes.find((b) => b.id === c.brick_type_id);
          const prev = byBrickMap.get(c.brick_type_id);
          byBrickMap.set(c.brick_type_id, {
            brickTypeId: c.brick_type_id,
            brickName: bt?.name || c.brick_type?.name || "Producto",
            quantity: (prev?.quantity || 0) + (c.cantidad_ingreso || 0),
          });
        }
      });

      const inProcessItems = Array.from(byBrickMap.values());
      const totalInProcess = inProcessItems.reduce((s, it) => s + it.quantity, 0);

      // Mini-historial de movimientos diarios recientes de este horno
      const recentMovements = movements
        .filter((m) => {
          const ref = m.reference_type || "";
          return (
            ref === `horno_ingreso:${config.name}` ||
            ref === `horno_salida:${config.name}` ||
            ref === `horno_merma:${config.name}`
          );
        })
        .slice(0, 5);

      return {
        config,
        activeCycle: activeCycles[0] || null,
        inProcessItems,
        totalInProcess,
        recentMovements,
      };
    });
  }, [cycles, brickTypes, movements]);

  // Métricas generales
  const stats = useMemo(() => {
    const activeCount = hornoData.filter((h) => h.totalInProcess > 0).length;
    const unitsInKilns = hornoData.reduce((sum, h) => sum + h.totalInProcess, 0);

    const completed = cycles.filter((c) => c.status === "finalizado" && c.rendimiento_pct);
    const avgRendimiento =
      completed.length > 0
        ? (completed.reduce((sum, c) => sum + (c.rendimiento_pct || 0), 0) / completed.length).toFixed(1)
        : "94.5";

    return {
      activeCount,
      unitsInKilns,
      avgRendimiento,
      totalCycles: cycles.length,
    };
  }, [hornoData, cycles]);

  const availableHornos = useMemo(
    () => hornoData.filter((h) => h.totalInProcess === 0).map((h) => h.config.name),
    [hornoData]
  );

  const pendingHornoOrderItems = useMemo(() => {
    const attendedSet = new Set(attendedOrderItems);
    const result: Array<{
      key: string;
      orderCode: string;
      customerName: string;
      brickTypeId: string;
      brickName: string;
      quantity: number;
      scheduledDate: string;
      horno_asignado_id: string | null;
    }> = [];

    orders.forEach((o) => {
      const opStatus =
        o.operational_status ||
        (o.order_type === "contra_produccion" ? "por_producir" : "listo_en_bodega");
      const isPendingProduction =
        o.status === "pendiente" &&
        o.delivery_status !== "entregado" &&
        o.delivery_status !== "cancelado" &&
        (opStatus === "por_producir" || o.order_type === "contra_produccion");

      if (!isPendingProduction) return;

      const orderCode = `#${o.id.slice(-6).toUpperCase()}`;
      const customerName = o.customer?.name || "Cliente";
      const fallbackDate = o.delivery_date
        ? o.delivery_date.split("-").reverse().join("/")
        : "Por definir";

      (o.items || []).forEach((it, idx) => {
        const key = `${o.id}::${it.id || it.brick_type_id || idx}`;
        if (attendedSet.has(key)) return;

        const brickName =
          it.brick_type?.name ||
          brickTypes.find((b) => b.id === it.brick_type_id)?.name ||
          "Ladrillo";

        let scheduledQty = it.quantity || 0;
        let scheduledDate = fallbackDate;

        if (o.notes) {
          const escaped = brickName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const match = o.notes.match(
            new RegExp(`${escaped}:\\s*([\\d.,]+)\\s*un\\.\\s*\\([^•]*•\\s*(\\d{2}/\\d{2}/\\d{4})\\)`)
          );
          if (match) {
            const parsedQty = Number(match[1].replace(/[.,]/g, ""));
            if (parsedQty > 0) scheduledQty = parsedQty;
            if (match[2]) scheduledDate = match[2];
          }
        }

        result.push({
          key,
          orderCode,
          customerName,
          brickTypeId: it.brick_type_id,
          brickName,
          quantity: scheduledQty,
          scheduledDate,
          horno_asignado_id: hornoAssignments[key] || null,
        });
      });
    });

    return result;
  }, [orders, brickTypes, attendedOrderItems, hornoAssignments]);

  const handleAssignOrderToHorno = (key: string, hornoName: string) => {
    if (!hornoName) return;
    setHornoAssignments((prev) => {
      const next = { ...prev, [key]: hornoName };
      try {
        localStorage.setItem("erp_horno_order_assignments", JSON.stringify(next));
      } catch {}
      return next;
    });
  };

  const handleLoadAssignedOrderIntoCard = (
    hornoName: string,
    item: { brickTypeId: string; quantity: number }
  ) => {
    updateCardForm(hornoName, {
      brickTypeId: item.brickTypeId,
      cantidadPrimera: String(item.quantity),
      cantidadEnhorne: String(item.quantity),
      error: null,
      success: null,
    });
  };

  // Unificar ciclos + movimientos diarios de hornos para que el historial siempre muestre todos los registros
  const allHistoryRows = useMemo(() => {
    const cycleIds = new Set(cycles.map((c) => c.id));
    const synthMap = new Map<string, HornoCycle>();

    movements.forEach((m) => {
      const ref = m.reference_type || "";
      if (
        !ref.startsWith("horno_ingreso:") &&
        !ref.startsWith("horno_salida:") &&
        !ref.startsWith("horno_merma:")
      ) {
        return;
      }
      if (m.reference_id && cycleIds.has(m.reference_id)) return;

      const hornoName = ref.split(":")[1] || "Horno 1";
      const dateStr = (m.created_at || "").split("T")[0] || today;
      const key = m.reference_id || `${hornoName}|${dateStr}|${m.brick_type_id}`;
      const existing = synthMap.get(key);
      const bt = brickTypes.find((b) => b.id === m.brick_type_id);

      const row: HornoCycle = existing || {
        id: key,
        folio: `REG-${dateStr.replace(/-/g, "").slice(-4)}`,
        horno_number: hornoName,
        fecha_ingreso: dateStr,
        hora_ingreso: "08:00",
        fecha_salida: ref.startsWith("horno_ingreso:") ? undefined : dateStr,
        brick_type_id: m.brick_type_id,
        cantidad_ingreso: 0,
        cantidad_salida_primera: 0,
        cantidad_merma: 0,
        quemador_id: "",
        status: ref.startsWith("horno_ingreso:") ? "en_quema" : "finalizado",
        created_at: m.created_at || new Date().toISOString(),
        items: [
          {
            brick_type_id: m.brick_type_id,
            brick_name: bt?.name || m.brick_type?.name || "Ladrillo",
            cantidad_ingreso: 0,
          },
        ],
      };

      if (ref.startsWith("horno_ingreso:")) {
        row.cantidad_ingreso += m.quantity || 0;
        if (row.items?.[0]) row.items[0].cantidad_ingreso += m.quantity || 0;
      } else if (ref.startsWith("horno_salida:")) {
        row.cantidad_salida_primera = (row.cantidad_salida_primera || 0) + (m.quantity || 0);
        row.status = "finalizado";
        row.fecha_salida = dateStr;
      } else if (ref.startsWith("horno_merma:")) {
        row.cantidad_merma = (row.cantidad_merma || 0) + (m.quantity || 0);
        row.status = "finalizado";
        row.fecha_salida = dateStr;
      }

      synthMap.set(key, row);
    });

    return [...cycles, ...Array.from(synthMap.values())].sort((a, b) =>
      (b.fecha_salida || b.fecha_ingreso || "").localeCompare(a.fecha_salida || a.fecha_ingreso || "")
    );
  }, [cycles, movements, brickTypes, today]);

  // Filtrado de la tabla de ciclos
  const filteredCycles = useMemo(() => {
    return allHistoryRows.filter((c) => {
      if (selectedHornoFilter !== "todos" && c.horno_number !== selectedHornoFilter) return false;
      if (selectedStatusFilter !== "todos" && c.status !== selectedStatusFilter) return false;
      return true;
    });
  }, [allHistoryRows, selectedHornoFilter, selectedStatusFilter]);

  const updateCardForm = (hornoName: string, patch: Partial<HornoCardFormState>) => {
    setCardForms((prev) => ({
      ...prev,
      [hornoName]: {
        ...prev[hornoName],
        ...patch,
      },
    }));
  };

  const handleCardSubmit = (e: React.FormEvent, hornoName: string) => {
    e.preventDefault();
    const form = cardForms[hornoName];
    if (!form) return;

    updateCardForm(hornoName, { error: null, success: null });

    const maxToday = getTodayDateString();
    if (!form.fecha || form.fecha > maxToday) {
      updateCardForm(hornoName, { error: "No se permiten fechas futuras." });
      return;
    }

    if (!form.brickTypeId) {
      updateCardForm(hornoName, { error: "Selecciona un tipo de ladrillo." });
      return;
    }

    if (form.tab === "enhorne") {
      const qty = Math.floor(Number(form.cantidadEnhorne) || 0);
      if (qty <= 0) {
        updateCardForm(hornoName, { error: "Ingresa una cantidad válida mayor a 0." });
        return;
      }

      const freshStock = store.getInventoryStock();
      const availablePatio = getPatioStock(form.brickTypeId, freshStock);
      if (qty > availablePatio) {
        const btName = brickTypes.find((b) => b.id === form.brickTypeId)?.name || "este producto";
        updateCardForm(hornoName, {
          error: `Stock insuficiente en Patio Secado para ${btName} (disponible: ${availablePatio.toLocaleString("es-BO")} unid.).`,
        });
        return;
      }

      const res = store.registerDailyHornoEnhorne({
        hornoNumber: hornoName,
        fecha: form.fecha,
        brickTypeId: form.brickTypeId,
        quantity: qty,
        userId: currentUser.id,
        userName: currentUser.name,
      });

      if (!res.success) {
        updateCardForm(hornoName, { error: res.error || "Error al registrar enhorne." });
        return;
      }

      updateCardForm(hornoName, {
        cantidadEnhorne: "",
        error: null,
        success: `Enhorne registrado: +${qty.toLocaleString("es-BO")} unid.`,
      });
      loadData();
    } else {
      const primera = Math.floor(Number(form.cantidadPrimera) || 0);
      const merma = Math.floor(Number(form.cantidadMerma) || 0);
      if (primera < 0 || merma < 0 || primera + merma <= 0) {
        updateCardForm(hornoName, { error: "Ingresa una cantidad de Primera o Merma mayor a 0." });
        return;
      }

      const res = store.registerDailyHornoDeshorne({
        hornoNumber: hornoName,
        fecha: form.fecha,
        brickTypeId: form.brickTypeId,
        primeraQty: primera,
        mermaQty: merma,
        userId: currentUser.id,
        userName: currentUser.name,
      });

      if (!res.success) {
        updateCardForm(hornoName, { error: res.error || "Error al registrar deshorne." });
        return;
      }

      const completedKeys = pendingHornoOrderItems
        .filter((it) => it.horno_asignado_id === hornoName && it.brickTypeId === form.brickTypeId)
        .map((it) => it.key);

      if (completedKeys.length > 0) {
        setAttendedOrderItems((prev) => {
          const next = Array.from(new Set([...prev, ...completedKeys]));
          try {
            localStorage.setItem("erp_horno_attended_order_items", JSON.stringify(next));
          } catch {}
          return next;
        });
        setHornoAssignments((prev) => {
          const next = { ...prev };
          completedKeys.forEach((k) => delete next[k]);
          try {
            localStorage.setItem("erp_horno_order_assignments", JSON.stringify(next));
          } catch {}
          return next;
        });
      }

      updateCardForm(hornoName, {
        cantidadPrimera: "",
        cantidadMerma: "0",
        error: null,
        success:
          completedKeys.length > 0
            ? `Deshorne registrado (${primera.toLocaleString("es-BO")} 1ra / ${merma.toLocaleString("es-BO")} merma) • Pedido marcado como Horneado / Completado.`
            : `Deshorne registrado: ${primera.toLocaleString("es-BO")} 1ra / ${merma.toLocaleString("es-BO")} merma.`,
      });
      loadData();
    }
  };

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-slate-50/50">
      <Header title="Producción • Ingreso y Salida de Hornos" />

      <div className="p-6 space-y-6 max-w-7xl mx-auto w-full">
        {/* Banner Superior sin botón general */}
        <PageHeroBanner
          badge="Gestión Térmica & Control de Cocción"
          badgeIcon={<Flame className="w-3.5 h-3.5" />}
          title="Ingreso & Salida de Hornos (Quema y Deshorne)"
          description="Registra diariamente cargas de enhorne y descargas de producción (primera y merma) en cada uno de los 6 hornos con sincronización automática al inventario y Kardex."
        />

        {/* 4 Métricas Clave */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-orange-100 text-orange-600 flex items-center justify-center font-bold">
              <Flame className="w-6 h-6 animate-pulse" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Hornos en Actividad</p>
              <h3 className="text-2xl font-black text-slate-800">
                {stats.activeCount} <span className="text-sm font-normal text-slate-400">/ 6 Hornos</span>
              </h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
              <Layers className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ladrillos en Fuego / Horno</p>
              <h3 className="text-2xl font-black text-slate-800">
                {stats.unitsInKilns.toLocaleString()} <span className="text-xs font-normal text-slate-400">unid</span>
              </h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold">
              <TrendingUp className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Rendimiento Promedio (1ra)</p>
              <h3 className="text-2xl font-black text-emerald-700">
                {stats.avgRendimiento}% <span className="text-xs font-normal text-slate-400">calidad</span>
              </h3>
            </div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex items-center space-x-4">
            <div className="w-12 h-12 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center font-bold">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Ciclos Registrados</p>
              <h3 className="text-2xl font-black text-slate-800">
                {stats.totalCycles} <span className="text-xs font-normal text-slate-400">quemadas</span>
              </h3>
            </div>
          </div>
        </div>

        {/* Alerta compacta de pedidos pendientes de horneado */}
        {pendingHornoOrderItems.length === 0 ? (
          <div className="px-4 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-center gap-2 text-xs text-emerald-800 font-medium">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>No hay pedidos pendientes de horneado.</span>
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50/90 border border-amber-300 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>Pedidos con stock insuficiente • Pendientes de horneado</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-200/90 text-amber-950 text-[11px] font-bold">
                {pendingHornoOrderItems.length} {pendingHornoOrderItems.length === 1 ? "pendiente" : "pendientes"}
              </span>
            </div>

            <div className="divide-y divide-amber-200/80 bg-white/80 rounded-lg border border-amber-200 overflow-hidden">
              {pendingHornoOrderItems.map((item) => {
                const chosenHorno =
                  selectedHornoByItem[item.key] || availableHornos[0] || "";
                return (
                  <div
                    key={item.key}
                    className="px-3 py-2 flex flex-col lg:flex-row lg:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                      {item.horno_asignado_id ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-100 text-orange-800 border border-orange-300">
                          En {item.horno_asignado_id}
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                          Pendiente
                        </span>
                      )}
                      <span className="font-bold text-slate-800">{item.brickName}</span>
                      <span className="text-slate-300">•</span>
                      <span className="font-semibold text-amber-900">
                        {item.quantity.toLocaleString("es-BO")} un.
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-slate-600">
                        Horneado: <strong className="text-slate-800">{item.scheduledDate}</strong>
                      </span>
                      <span className="text-slate-300">•</span>
                      <span className="text-slate-600">
                        Pedido <strong className="text-slate-800">{item.orderCode}</strong> ({item.customerName})
                      </span>
                    </div>

                    {!item.horno_asignado_id && (
                      <div className="flex items-center gap-1.5 shrink-0 self-start lg:self-auto">
                        <select
                          value={chosenHorno}
                          onChange={(e) =>
                            setSelectedHornoByItem((prev) => ({
                              ...prev,
                              [item.key]: e.target.value,
                            }))
                          }
                          disabled={availableHornos.length === 0}
                          className="px-2 py-1 rounded-md text-[11px] font-semibold bg-white border border-amber-300 text-slate-800 focus:ring-2 focus:ring-amber-500 disabled:opacity-50"
                        >
                          {availableHornos.length === 0 ? (
                            <option value="">Sin hornos disponibles</option>
                          ) : (
                            availableHornos.map((hName) => (
                              <option key={hName} value={hName}>
                                {hName} (Disponible)
                              </option>
                            ))
                          )}
                        </select>
                        <button
                          type="button"
                          disabled={!chosenHorno || availableHornos.length === 0}
                          onClick={() => handleAssignOrderToHorno(item.key, chosenHorno)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-orange-600 hover:bg-orange-700 text-white transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Enviar a Horno
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel de Estado Visual de los 6 Hornos */}
        <div className="space-y-3">
          <div>
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <Thermometer className="w-5 h-5 text-orange-600" />
              <span>Control Diario por Horno (Hornos 1 al 6)</span>
            </h2>
            <p className="text-xs text-slate-500">
              Registra directamente la carga (enhorne) o descarga (deshorne) por fecha y tipo de ladrillo en cada horno.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {hornoData.map(({ config, inProcessItems, totalInProcess, recentMovements }) => {
              const isOccupied = totalInProcess > 0;
              const capacityPct = Math.min(100, Math.round((totalInProcess / config.capacity) * 100));
              const form = cardForms[config.name];

              const patioAvailable = form?.brickTypeId ? getPatioStock(form.brickTypeId) : 0;
              const inHornoForBrick =
                inProcessItems.find((it) => it.brickTypeId === form?.brickTypeId)?.quantity || 0;

              return (
                <div
                  key={config.name}
                  className={`rounded-2xl border-2 transition-all duration-200 flex flex-col justify-between overflow-hidden ${config.cardClass}`}
                >
                  {/* Barra de color superior identificadora del Horno */}
                  <div className={`h-1.5 w-full ${config.accentBarClass}`} />

                  {/* Cabecera del Horno */}
                  <div className={`p-4 pb-3 border-b flex items-start justify-between gap-2 ${config.headerClass}`}>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={`text-base font-black ${config.titleClass}`}>{config.name}</h3>
                        {isOccupied ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-600 text-white">
                            <Flame className="w-3 h-3 mr-1" /> En Proceso
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3 mr-1" /> Disponible
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{config.type}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[10px] uppercase font-semibold text-slate-400 block">Acumulado</span>
                      <span className="text-sm font-black text-slate-800">
                        {totalInProcess.toLocaleString("es-BO")} unid.
                      </span>
                    </div>
                  </div>

                  {/* Barra de ocupación + Desglose acumulado en proceso */}
                  <div className="px-4 pt-3 space-y-2">
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] font-semibold text-slate-500">
                        <span>Capacidad</span>
                        <span>
                          {totalInProcess.toLocaleString("es-BO")} / {config.capacity.toLocaleString("es-BO")} ({capacityPct}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden border border-slate-200">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            isOccupied ? "bg-orange-500" : "bg-slate-300"
                          }`}
                          style={{ width: `${capacityPct}%` }}
                        />
                      </div>
                    </div>

                    {inProcessItems.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {inProcessItems.map((it) => (
                          <span
                            key={it.brickTypeId}
                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900"
                          >
                            {it.brickName}: {it.quantity.toLocaleString("es-BO")}
                          </span>
                        ))}
                      </div>
                    )}

                    {pendingHornoOrderItems.some((it) => it.horno_asignado_id === config.name) && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1">
                          <Flame className="w-3 h-3 text-amber-600" />
                          <span>Pedidos Asignados a este Horno</span>
                        </div>
                        <div className="space-y-1.5">
                          {pendingHornoOrderItems
                            .filter((it) => it.horno_asignado_id === config.name)
                            .map((assigned) => (
                              <div
                                key={assigned.key}
                                className="flex items-center justify-between gap-2 bg-white/90 px-2 py-1.5 rounded border border-amber-200/80 text-[11px]"
                              >
                                <span className="text-slate-700 font-medium leading-tight">
                                  Pedido <strong>{assigned.orderCode}</strong> • {assigned.customerName} • {assigned.brickName} •{" "}
                                  <strong>{assigned.quantity.toLocaleString("es-BO")} un.</strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleLoadAssignedOrderIntoCard(config.name, assigned)}
                                  className="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold shrink-0 cursor-pointer"
                                >
                                  Cargar datos
                                </button>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Pestañas internas y Formulario compacto de registro diario */}
                  <div className="p-4 space-y-3 flex-1">
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => updateCardForm(config.name, { tab: "enhorne", error: null, success: null })}
                        className={`py-1.5 px-2 rounded-md transition cursor-pointer ${
                          form?.tab === "enhorne"
                            ? "bg-white text-orange-700 shadow-xs"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        Registrar Carga / Enhorne
                      </button>
                      <button
                        type="button"
                        onClick={() => updateCardForm(config.name, { tab: "deshorne", error: null, success: null })}
                        className={`py-1.5 px-2 rounded-md transition cursor-pointer ${
                          form?.tab === "deshorne"
                            ? "bg-white text-emerald-700 shadow-xs"
                            : "text-slate-500 hover:text-slate-700"
                        }`}
                      >
                        Registrar Producción / Deshorne
                      </button>
                    </div>

                    <form onSubmit={(e) => handleCardSubmit(e, config.name)} className="space-y-2.5 text-xs">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Fecha *</label>
                          <input
                            type="date"
                            required
                            max={today}
                            value={form?.fecha || today}
                            onChange={(e) => updateCardForm(config.name, { fecha: e.target.value })}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-medium focus:ring-2 focus:ring-orange-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">Tipo de Ladrillo *</label>
                          <select
                            required
                            value={form?.brickTypeId || ""}
                            onChange={(e) => updateCardForm(config.name, { brickTypeId: e.target.value })}
                            className="w-full px-2 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-medium focus:ring-2 focus:ring-orange-500"
                          >
                            {brickTypes.map((bt) => (
                              <option key={bt.id} value={bt.id}>
                                {bt.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {form?.tab === "enhorne" ? (
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-600">Cantidad Cargada *</label>
                            <span className="text-[10px] text-slate-500">
                              Patio Secado: <strong>{patioAvailable.toLocaleString("es-BO")}</strong>
                            </span>
                          </div>
                          <input
                            type="number"
                            min={1}
                            required
                            placeholder="Ej. 5000"
                            value={form?.cantidadEnhorne || ""}
                            onChange={(e) => updateCardForm(config.name, { cantidadEnhorne: e.target.value })}
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs font-semibold focus:ring-2 focus:ring-orange-500"
                          />
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold text-slate-600">Producción Salida</span>
                            <span className="text-[10px] text-slate-500">
                              En horno: <strong>{inHornoForBrick.toLocaleString("es-BO")}</strong>
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-emerald-700 mb-0.5">
                                Primera / Buena *
                              </label>
                              <input
                                type="number"
                                min={0}
                                required
                                placeholder="Ej. 4500"
                                value={form?.cantidadPrimera || ""}
                                onChange={(e) => updateCardForm(config.name, { cantidadPrimera: e.target.value })}
                                className="w-full px-2.5 py-1.5 border border-emerald-300 rounded-lg bg-white text-xs font-semibold focus:ring-2 focus:ring-emerald-500"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-rose-700 mb-0.5">
                                Merma
                              </label>
                              <input
                                type="number"
                                min={0}
                                value={form?.cantidadMerma ?? "0"}
                                onChange={(e) => updateCardForm(config.name, { cantidadMerma: e.target.value })}
                                className="w-full px-2.5 py-1.5 border border-rose-300 rounded-lg bg-white text-xs font-semibold focus:ring-2 focus:ring-rose-500"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {form?.error && (
                        <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] flex items-start gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{form.error}</span>
                        </div>
                      )}

                      {form?.success && (
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>{form.success}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={
                          !form?.fecha ||
                          form.fecha > today ||
                          !form?.brickTypeId ||
                          (form?.tab === "enhorne"
                            ? (Number(form?.cantidadEnhorne) || 0) <= 0
                            : (Number(form?.cantidadPrimera) || 0) + (Number(form?.cantidadMerma) || 0) <= 0)
                        }
                        className={`w-full py-2 px-3 rounded-lg font-bold text-xs text-white transition shadow-xs flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                          form?.tab === "enhorne"
                            ? "bg-orange-600 hover:bg-orange-700"
                            : "bg-emerald-600 hover:bg-emerald-700"
                        }`}
                      >
                        {form?.tab === "enhorne" ? (
                          <>
                            <Flame className="w-3.5 h-3.5" />
                            <span>Registrar Enhorne</span>
                          </>
                        ) : (
                          <>
                            <Warehouse className="w-3.5 h-3.5" />
                            <span>Registrar Deshorne a Bodega</span>
                          </>
                        )}
                      </button>
                    </form>
                  </div>

                  {/* Mini-historial de registros diarios recientes de este horno */}
                  <div className="px-4 py-3 bg-slate-50/90 border-t border-slate-100 space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <History className="w-3 h-3" />
                      <span>Registros Recientes</span>
                    </div>
                    {recentMovements.length === 0 ? (
                      <p className="text-[11px] text-slate-400 italic">Sin movimientos diarios registrados aún.</p>
                    ) : (
                      <ul className="space-y-1">
                        {recentMovements.map((mov) => {
                          const isIngreso = mov.reference_type?.startsWith("horno_ingreso:");
                          const isMerma = mov.reference_type?.startsWith("horno_merma:");
                          const dateLabel = (mov.created_at || "").split("T")[0];
                          const brickName =
                            mov.brick_type?.name ||
                            brickTypes.find((b) => b.id === mov.brick_type_id)?.name ||
                            "Ladrillo";

                          return (
                            <li
                              key={mov.id}
                              className="flex items-center justify-between text-[11px] bg-white px-2 py-1 rounded-md border border-slate-200/70"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                {isIngreso ? (
                                  <ArrowDownCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
                                ) : (
                                  <ArrowUpCircle
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      isMerma ? "text-rose-600" : "text-emerald-600"
                                    }`}
                                  />
                                )}
                                <span className="text-slate-400 font-mono shrink-0">{dateLabel}</span>
                                <span className="truncate font-medium text-slate-700">{brickName}</span>
                              </div>
                              <span
                                className={`font-bold shrink-0 ml-2 ${
                                  isIngreso
                                    ? "text-orange-700"
                                    : isMerma
                                    ? "text-rose-700"
                                    : "text-emerald-700"
                                }`}
                              >
                                {isIngreso ? `+${mov.quantity.toLocaleString("es-BO")}` : isMerma ? `-${mov.quantity.toLocaleString("es-BO")} merma` : `+${mov.quantity.toLocaleString("es-BO")} 1ra`}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Historial Completo de Quemadas y Deshornes */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-5 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FlameKindling className="w-5 h-5 text-orange-600" />
                <span>Historial de Ciclos de Quema y Deshorne</span>
              </h3>
              <p className="text-xs text-slate-500">
                Registro histórico con auditoría de rendimientos, descarte y clasificación.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center space-x-2">
                <label className="text-xs font-semibold text-slate-500">Horno:</label>
                <select
                  value={selectedHornoFilter}
                  onChange={(e) => setSelectedHornoFilter(e.target.value)}
                  className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                >
                  <option value="todos">Todos los Hornos</option>
                  {HORNO_CONFIGS.map((h) => (
                    <option key={h.name} value={h.name}>
                      {h.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-2">
                <label className="text-xs font-semibold text-slate-500">Estado:</label>
                <select
                  value={selectedStatusFilter}
                  onChange={(e) => setSelectedStatusFilter(e.target.value)}
                  className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700 focus:ring-2 focus:ring-orange-500 focus:outline-hidden"
                >
                  <option value="todos">Todos los Estados</option>
                  <option value="en_quema">En Quema</option>
                  <option value="enfriando">Enfriando</option>
                  <option value="finalizado">Finalizados / Deshornados</option>
                </select>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-500 uppercase font-semibold text-[11px] border-b border-slate-200">
                  <th className="py-3 px-4">Folio / Horno</th>
                  <th className="py-3 px-4">Fecha de Registro</th>
                  <th className="py-3 px-4">Tipo Ladrillo</th>
                  <th className="py-3 px-4 text-right">Cantidad Ingresado</th>
                  <th className="py-3 px-4 text-right">Merma</th>
                  <th className="py-3 px-4 text-center">Estado</th>
                  <th className="py-3 px-4 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCycles.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-400">
                      No se encontraron registros de hornos con los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  filteredCycles.map((c) => {
                    const cantidadMostrar =
                      c.status === "finalizado" && (c.cantidad_salida_primera || 0) > 0
                        ? c.cantidad_salida_primera || 0
                        : c.cantidad_ingreso || 0;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <span className="font-mono font-bold text-slate-800">{c.folio}</span>
                          <span className="block font-bold text-orange-700 text-[11px]">{c.horno_number}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 font-medium">
                          {c.fecha_salida || c.fecha_ingreso}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-800">{getCycleBrickSummary(c)}</td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-emerald-700">
                          {cantidadMostrar.toLocaleString("es-BO")}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-rose-600 font-semibold">
                          {(c.cantidad_merma || 0).toLocaleString("es-BO")}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            <CheckCircle2 className="w-3 h-3 mr-0.5 text-emerald-600" /> Finalizado
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingRecord({
                                  id: c.id,
                                  folio: c.folio,
                                  horno_number: c.horno_number,
                                  fecha: c.fecha_salida || c.fecha_ingreso || today,
                                  brick_type_id: c.brick_type_id,
                                  cantidad: cantidadMostrar,
                                  cantidad_merma: c.cantidad_merma || 0,
                                  status: c.status,
                                })
                              }
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 transition cursor-pointer"
                              title="Editar registro"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`¿Eliminar el registro ${c.folio} (${c.horno_number}) del historial?`)) {
                                  store.deleteHornoCycleRecord(c.id);
                                  loadData();
                                }
                              }}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 transition cursor-pointer"
                              title="Eliminar registro"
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

      {editingRecord && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Editar Registro de Horno</h3>
                <p className="text-[11px] text-slate-500 font-mono">{editingRecord.folio}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                store.updateHornoCycleRecord(editingRecord.id, {
                  horno_number: editingRecord.horno_number,
                  fecha: editingRecord.fecha,
                  brick_type_id: editingRecord.brick_type_id,
                  cantidad: Math.max(0, Number(editingRecord.cantidad) || 0),
                  cantidad_merma: Math.max(0, Number(editingRecord.cantidad_merma) || 0),
                  status: editingRecord.status,
                });
                setEditingRecord(null);
                loadData();
              }}
              className="p-5 space-y-3.5 text-xs"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Horno</label>
                  <select
                    value={editingRecord.horno_number}
                    onChange={(e) => setEditingRecord({ ...editingRecord, horno_number: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    {HORNO_CONFIGS.map((h) => (
                      <option key={h.name} value={h.name}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Fecha</label>
                  <input
                    type="date"
                    value={editingRecord.fecha}
                    onChange={(e) => setEditingRecord({ ...editingRecord, fecha: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tipo de Ladrillo</label>
                <select
                  value={editingRecord.brick_type_id}
                  onChange={(e) => setEditingRecord({ ...editingRecord, brick_type_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white"
                >
                  {brickTypes.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cantidad</label>
                  <input
                    type="number"
                    min={0}
                    value={editingRecord.cantidad}
                    onChange={(e) => setEditingRecord({ ...editingRecord, cantidad: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Merma</label>
                  <input
                    type="number"
                    min={0}
                    value={editingRecord.cantidad_merma}
                    onChange={(e) => setEditingRecord({ ...editingRecord, cantidad_merma: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg bg-white font-mono"
                  />
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditingRecord(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-700 text-white rounded-lg cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
