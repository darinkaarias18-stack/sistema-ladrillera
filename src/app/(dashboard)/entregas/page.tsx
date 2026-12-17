"use client";

import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { store } from "@/lib/store";
import { supabaseSync } from "@/lib/supabase-sync";
import {
  Order,
  Customer,
  BrickType,
  Employee,
  OrderOperationalStatus,
  DeliveryStatus,
} from "@/types/database.types";
import { useEffect, useState, useMemo } from "react";
import {
  Truck,
  Calendar,
  MapPin,
  Phone,
  Printer,
  Search,
  CheckCircle2,
  Clock,
  MessageCircle,
  PackageOpen,
  X,
  BellRing,
  BellCheck,
  Lock,
  AlertTriangle,
  Flame,
  CalendarClock,
  UserCheck,
  Globe2,
  FileText,
  Navigation,
  Trash2,
} from "lucide-react";

type EntregasTab = "listos" | "comprometidos" | "entregados";
type ModalityKind = "fabrica" | "obra" | "exportacion";

function getOrderOpStatus(order: Order): OrderOperationalStatus {
  if (order.operational_status) return order.operational_status;
  if (order.status === "cancelado" || order.delivery_status === "cancelado") return "cancelado";
  if (order.status === "vendido" || order.delivery_status === "entregado") return "entregado";
  return order.order_type === "contra_produccion" ? "por_producir" : "listo_en_bodega";
}

function getDeliveryModality(order: Order): ModalityKind {
  if (order.delivery_type === "exportacion") return "exportacion";
  if (order.delivery_type === "obra" || order.delivery_type === "envio") return "obra";
  return "fabrica";
}

function getDaysInPatio(order: Order): number {
  const ref = order.ready_at || order.created_at;
  if (!ref) return 0;
  const diffMs = Date.now() - new Date(ref).getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
}

function formatShortDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("es-BO", { day: "2-digit", month: "2-digit" });
}

export default function EntregasPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [brickTypes, setBrickTypes] = useState<BrickType[]>([]);
  const [search, setSearch] = useState("");
  const [activeTab, setActiveTab] = useState<EntregasTab>("listos");
  const [typeFilter, setTypeFilter] = useState<string>("todos");

  // Modales
  const [dispatchOrder, setDispatchOrder] = useState<Order | null>(null);
  const [confirmFabricaOrder, setConfirmFabricaOrder] = useState<Order | null>(null);
  const [obraOrder, setObraOrder] = useState<Order | null>(null);
  const [exportOrder, setExportOrder] = useState<Order | null>(null);
  const [planOrder, setPlanOrder] = useState<Order | null>(null);

  // Estado Modal Retiro en Fábrica
  const [pickupPerson, setPickupPerson] = useState("");
  const [fabricaPlate, setFabricaPlate] = useState("");
  const [fabricaNotes, setFabricaNotes] = useState("");

  // Estado Modal Puesto en Obra (Asignar Chofer / Despachar)
  const [obraDriverId, setObraDriverId] = useState("");
  const [obraDriverName, setObraDriverName] = useState("");
  const [obraPlate, setObraPlate] = useState("");
  const [obraFlowStatus, setObraFlowStatus] = useState<DeliveryStatus>("programado");
  const [obraNotes, setObraNotes] = useState("");

  // Estado Modal Exportación (Gestionar Exportación / Despacho)
  const [exportDriverId, setExportDriverId] = useState("");
  const [exportDriverName, setExportDriverName] = useState("");
  const [exportPlate, setExportPlate] = useState("");
  const [exportDocNumber, setExportDocNumber] = useState("");
  const [exportFlowStatus, setExportFlowStatus] = useState<DeliveryStatus>("programado");
  const [exportNotes, setExportNotes] = useState("");

  // Estado Modal Pre-asignar Despacho (Comprometidos)
  const [planDriverId, setPlanDriverId] = useState("");
  const [planPlate, setPlanPlate] = useState("");
  const [planDate, setPlanDate] = useState("");

  const loadData = () => {
    setOrders(store.getOrders());
    setCustomers(store.getCustomers());
    setEmployees(store.getEmployees().filter((e) => e.active));
    setBrickTypes(store.getBrickTypes().filter((b) => b.active));
  };

  useEffect(() => {
    queueMicrotask(loadData);
    const events = ["erp_orders_updated", "erp_inventory_updated", "erp_sync_completed"];
    events.forEach((ev) => window.addEventListener(ev, loadData));
    const handleDeleteOrder = async (order: Order) => {
    const shortId = order.id.slice(-6).toUpperCase();
    const clientName = order.customer?.name || "Cliente";
    if (
      !window.confirm(
        `¿Estás seguro de eliminar definitivamente el pedido #${shortId} de "${clientName}"?\n\nEsta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    const res = await supabaseSync.pushChangeDetailed("orders", "delete", undefined, order.id);
    if (!res.success) {
      window.alert(`No se pudo eliminar el pedido en Supabase:\n\n${res.error || "Error desconocido"}`);
      return;
    }
    store.deleteOrder(order.id, true);
    loadData();
  };

  return () => {
      events.forEach((ev) => window.removeEventListener(ev, loadData));
    };
  }, []);

  const activeOrders = useMemo(
    () => orders.filter((o) => getOrderOpStatus(o) !== "cancelado"),
    [orders]
  );

  // Clasificación en las 3 vistas + métricas
  const stats = useMemo(() => {
    let listosCount = 0;
    let listosUnits = 0;
    let comprometidosCount = 0;
    let comprometidosUnits = 0;
    let entregadosCount = 0;
    let entregadosUnits = 0;
    let rezagoAlertaCount = 0;
    let rezagoCriticoCount = 0;

    activeOrders.forEach((o) => {
      const op = getOrderOpStatus(o);
      const modality = getDeliveryModality(o);
      const units = (o.items || []).reduce((acc, i) => acc + i.quantity, 0);

      if (op === "listo_en_bodega") {
        listosCount++;
        listosUnits += units;
        if (modality === "fabrica") {
          const days = getDaysInPatio(o);
          if (days > 7) rezagoCriticoCount++;
          else if (days >= 4) rezagoAlertaCount++;
        }
      } else if (op === "por_producir") {
        comprometidosCount++;
        comprometidosUnits += units;
      } else if (op === "entregado") {
        entregadosCount++;
        entregadosUnits += units;
      }
    });

    return {
      listosCount,
      listosUnits,
      comprometidosCount,
      comprometidosUnits,
      entregadosCount,
      entregadosUnits,
      rezagoTotalCount: rezagoAlertaCount + rezagoCriticoCount,
      rezagoCriticoCount,
    };
  }, [activeOrders]);

  // Filtrado por pestaña, modalidad y búsqueda
  const filteredOrders = useMemo(() => {
    return activeOrders.filter((o) => {
      const op = getOrderOpStatus(o);
      if (activeTab === "listos" && op !== "listo_en_bodega") return false;
      if (activeTab === "comprometidos" && op !== "por_producir") return false;
      if (activeTab === "entregados" && op !== "entregado") return false;

      const modality = getDeliveryModality(o);
      if (typeFilter !== "todos" && modality !== typeFilter) return false;

      if (search.trim()) {
        const q = search.toLowerCase();
        const custName = o.customer?.name?.toLowerCase() || "";
        const driverName = (o.driver?.full_name || o.driver_name || "").toLowerCase();
        const address = o.delivery_address?.toLowerCase() || "";
        const phone = o.contact_phone?.toLowerCase() || "";
        const plate = o.vehicle_plate?.toLowerCase() || "";
        const pickup = o.pickup_person?.toLowerCase() || "";
        const doc = o.export_doc_number?.toLowerCase() || "";
        const id = o.id.toLowerCase();
        const handleDeleteOrder = async (order: Order) => {
    const shortId = order.id.slice(-6).toUpperCase();
    const clientName = order.customer?.name || "Cliente";
    if (
      !window.confirm(
        `¿Estás seguro de eliminar definitivamente el pedido #${shortId} de "${clientName}"?\n\nEsta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    const res = await supabaseSync.pushChangeDetailed("orders", "delete", undefined, order.id);
    if (!res.success) {
      window.alert(`No se pudo eliminar el pedido en Supabase:\n\n${res.error || "Error desconocido"}`);
      return;
    }
    store.deleteOrder(order.id, true);
    loadData();
  };

  return (
          custName.includes(q) ||
          driverName.includes(q) ||
          address.includes(q) ||
          phone.includes(q) ||
          plate.includes(q) ||
          pickup.includes(q) ||
          doc.includes(q) ||
          id.includes(q)
        );
      }

      return true;
    });
  }, [activeOrders, activeTab, typeFilter, search]);

  // Abrir Modal Retiro en Fábrica
  const openFabricaModal = (order: Order) => {
    setPickupPerson(order.pickup_person || order.customer?.name || "");
    setFabricaPlate(order.vehicle_plate || "");
    setFabricaNotes("");
    setConfirmFabricaOrder(order);
  };

  const handleFabricaSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmFabricaOrder) return;
    store.confirmOrderDelivery(confirmFabricaOrder.id, {
      pickupPerson: pickupPerson.trim() || "Retiro directo en planta",
      vehiclePlate: fabricaPlate.trim() || undefined,
      notes: fabricaNotes.trim() || undefined,
    });
    setConfirmFabricaOrder(null);
    loadData();
  };

  // Abrir Modal Puesto en Obra
  const openObraModal = (order: Order) => {
    setObraDriverId(order.driver_id || "");
    setObraDriverName(order.driver_name || "");
    setObraPlate(order.vehicle_plate || "");
    setObraFlowStatus(order.delivery_status === "en_ruta" ? "en_ruta" : "programado");
    setObraNotes("");
    setObraOrder(order);
  };

  const handleObraSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!obraOrder) return;
    const selectedEmp = employees.find((emp) => emp.id === obraDriverId);
    store.updateOrderLogistics(obraOrder.id, {
      deliveryStatus: obraFlowStatus,
      driverId: obraDriverId || undefined,
      driverName: selectedEmp?.full_name || obraDriverName.trim() || undefined,
      vehiclePlate: obraPlate.trim() || undefined,
      notes: obraNotes.trim() || undefined,
    });
    setObraOrder(null);
    loadData();
  };

  // Abrir Modal Exportación
  const openExportModal = (order: Order) => {
    setExportDriverId(order.driver_id || "");
    setExportDriverName(order.driver_name || "");
    setExportPlate(order.vehicle_plate || "");
    setExportDocNumber(order.export_doc_number || "");
    setExportFlowStatus(order.delivery_status === "en_ruta" ? "en_ruta" : "programado");
    setExportNotes("");
    setExportOrder(order);
  };

  const handleExportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exportOrder) return;
    const selectedEmp = employees.find((emp) => emp.id === exportDriverId);
    store.updateOrderLogistics(exportOrder.id, {
      deliveryStatus: exportFlowStatus,
      driverId: exportDriverId || undefined,
      driverName: selectedEmp?.full_name || exportDriverName.trim() || undefined,
      vehiclePlate: exportPlate.trim() || undefined,
      exportDocNumber: exportDocNumber.trim() || undefined,
      notes: exportNotes.trim() || undefined,
    });
    setExportOrder(null);
    loadData();
  };

  const openPlanModal = (order: Order) => {
    setPlanDriverId(order.driver_id || "");
    setPlanPlate(order.vehicle_plate || "");
    setPlanDate(order.delivery_date ? order.delivery_date.split("T")[0] : "");
    setPlanOrder(order);
  };

  const handlePlanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planOrder) return;
    store.updateOrderDispatchPlan(planOrder.id, {
      driverId: planDriverId,
      vehiclePlate: planPlate.trim(),
      deliveryDate: planDate,
    });
    setPlanOrder(null);
    loadData();
  };

  const handleMarkNotified = (orderId: string) => {
    store.markOrderNotified(orderId);
    loadData();
  };

  const sendWhatsAppNotification = (order: Order) => {
    const cust = customers.find((c) => c.id === order.customer_id);
    const driverName =
      employees.find((e) => e.id === order.driver_id)?.full_name || order.driver_name;
    const totalUnits = (order.items || []).reduce((sum, item) => sum + item.quantity, 0);
    const op = getOrderOpStatus(order);
    const modality = getDeliveryModality(order);

    let msg = `*AVISO DE DESPACHO & ENTREGA - INCEGUA S.R.L.*\n\n`;
    msg += `*Folio:* #${order.id.slice(-6).toUpperCase()}\n`;
    msg += `*Cliente:* ${cust?.name || "Cliente"}\n`;
    if (order.contact_phone) msg += `*Teléfono:* ${order.contact_phone}\n`;
    msg += `*Estado:* ${op === "listo_en_bodega" ? "Listo en Patio para Retiro/Despacho" : op === "por_producir" ? "En Producción / Programado" : "Entregado"}\n`;
    const delivLabel =
      modality === "obra"
        ? "Puesto en Obra"
        : modality === "exportacion"
        ? "Exportación"
        : "Puesto en Fábrica";
    msg += `*Modalidad:* ${delivLabel}\n`;
    if (order.delivery_address) msg += `*Destino/Dirección:* ${order.delivery_address}\n`;
    if (driverName) msg += `*Chofer / Transportista:* ${driverName}\n`;
    if (order.vehicle_plate) msg += `*Placa:* ${order.vehicle_plate}\n`;
    if (order.export_doc_number) msg += `*Doc. Exportación:* ${order.export_doc_number}\n`;
    msg += `*Fecha programada:* ${order.delivery_date ? new Date(order.delivery_date).toLocaleDateString("es-BO") : "Por coordinar"}\n`;
    msg += `*Total ladrillos:* ${totalUnits.toLocaleString()} unidades\n\n`;
    msg += `*Detalle de Carga:*\n`;
    (order.items || []).forEach((item) => {
      const brick = brickTypes.find((b) => b.id === item.brick_type_id);
      msg += `- ${item.quantity.toLocaleString()} x ${brick?.name || "Ladrillo"}\n`;
    });
    if (order.notes) msg += `\n*Observaciones:* ${order.notes}\n`;

    const targetPhone = order.contact_phone?.replace(/\D/g, "") || "59169370911";
    const waUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
    window.open(waUrl, "_blank");
  };

  const handleDeleteOrder = async (order: Order) => {
    const shortId = order.id.slice(-6).toUpperCase();
    const clientName = order.customer?.name || "Cliente";
    if (
      !window.confirm(
        `¿Estás seguro de eliminar definitivamente el pedido #${shortId} de "${clientName}"?\n\nEsta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    const res = await supabaseSync.pushChangeDetailed("orders", "delete", undefined, order.id);
    if (!res.success) {
      window.alert(`No se pudo eliminar el pedido en Supabase:\n\n${res.error || "Error desconocido"}`);
      return;
    }
    store.deleteOrder(order.id, true);
    loadData();
  };

  return (
    <>
      <Header title="Control de Patio, Despachos & Entregas" />

      <div className={obraOrder ? "hidden" : "p-6 space-y-6"}>
        <PageHeroBanner
          badge="Logística & Despachos"
          badgeIcon={<Truck className="w-3.5 h-3.5" />}
          title="Entregas"
          description="Control de patio, entregas en ruta, pedidos comprometidos en horno e historial de despachos completados."
        />

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => setActiveTab("listos")}
            className={`text-left bg-white p-5 rounded-xl border shadow-xs flex items-center space-x-4 transition ${
              activeTab === "listos"
                ? "border-emerald-400 ring-2 ring-emerald-100"
                : "border-slate-200 hover:border-emerald-300"
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <PackageOpen className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
                Listas en Patio
              </p>
              <h3 className="text-2xl font-black text-slate-900 mt-0.5">{stats.listosCount}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {stats.listosUnits.toLocaleString("es-BO")} un. disponibles hoy
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("comprometidos")}
            className={`text-left bg-white p-5 rounded-xl border shadow-xs flex items-center space-x-4 transition ${
              activeTab === "comprometidos"
                ? "border-amber-400 ring-2 ring-amber-100"
                : "border-slate-200 hover:border-amber-300"
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-amber-100 flex items-center justify-center text-amber-700 shrink-0">
              <Flame className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                Comprometidas (Horno)
              </p>
              <h3 className="text-2xl font-black text-slate-900 mt-0.5">{stats.comprometidosCount}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {stats.comprometidosUnits.toLocaleString("es-BO")} un. por producir
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("listos");
              setTypeFilter("fabrica");
            }}
            className={`text-left bg-white p-5 rounded-xl border shadow-xs flex items-center space-x-4 transition ${
              stats.rezagoCriticoCount > 0
                ? "border-rose-200 hover:border-rose-300"
                : "border-slate-200 hover:border-amber-300"
            }`}
          >
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                stats.rezagoCriticoCount > 0
                  ? "bg-rose-100 text-rose-600"
                  : "bg-amber-50 text-amber-600"
              }`}
            >
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Rezago en Patio (&gt;3d)
              </p>
              <h3 className="text-2xl font-black text-slate-900 mt-0.5">{stats.rezagoTotalCount}</h3>
              <p className="text-[11px] text-rose-600 font-medium mt-0.5">
                {stats.rezagoCriticoCount > 0
                  ? `${stats.rezagoCriticoCount} críticos (+7 días)`
                  : "Sin rezagos críticos (+7d)"}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("entregados")}
            className={`text-left bg-white p-5 rounded-xl border shadow-xs flex items-center space-x-4 transition ${
              activeTab === "entregados"
                ? "border-slate-400 ring-2 ring-slate-100"
                : "border-slate-200 hover:border-slate-300"
            }`}
          >
            <div className="w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-700 shrink-0">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                Historial Entregados
              </p>
              <h3 className="text-2xl font-black text-slate-900 mt-0.5">{stats.entregadosCount}</h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {stats.entregadosUnits.toLocaleString("es-BO")} un. despachadas
              </p>
            </div>
          </button>
        </div>

        {/* Pestañas Inteligentes + Filtros */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Pestaña Historial Entregados */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab(activeTab === "entregados" ? "listos" : "entregados")}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                  activeTab === "entregados"
                    ? "bg-slate-800 text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Historial Entregados</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                    activeTab === "entregados" ? "bg-slate-700 text-white" : "bg-slate-200 text-slate-800"
                  }`}
                >
                  {stats.entregadosCount}
                </span>
              </button>
            </div>

            {/* Modalidad + Búsqueda */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="todos">Todas las Modalidades</option>
                <option value="fabrica">1. Puesto en Fábrica</option>
                <option value="obra">2. Puesto en Obra</option>
                <option value="exportacion">3. Exportación</option>
              </select>

              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Buscar cliente, folio, placa, chofer..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs focus:ring-2 focus:ring-orange-500 bg-white"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Tabla Operativa de Entregas */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px] whitespace-nowrap">
                  <th className="py-3 px-4">Folio & Fabricación</th>
                  <th className="py-3 px-4">Cliente & Contacto</th>
                  <th className="py-3 px-4">Carga de Ladrillos</th>
                  <th className="py-3 px-4">Modalidad & Logística</th>
                  {activeTab === "listos" && <th className="py-3 px-4">Control de Patio / Ruta</th>}
                  {activeTab === "comprometidos" && <th className="py-3 px-4">Fecha Est. / Planificación</th>}
                  {activeTab === "entregados" && <th className="py-3 px-4">Fecha & Retiro Confirmado</th>}
                  <th className="py-3 px-4 text-right">Salida / Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="p-12 text-center text-slate-400">
                      <Truck className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                      <p className="font-medium text-slate-600">
                        No hay registros en esta vista con los filtros actuales.
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {activeTab === "listos"
                          ? "Los pedidos con stock disponible aparecerán aquí listos para despacho."
                          : activeTab === "comprometidos"
                          ? "Los pedidos vendidos contra producción aparecerán aquí hasta salir del horno."
                          : "Las entregas confirmadas se registrarán en este historial."}
                      </p>
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((order) => {
                    const op = getOrderOpStatus(order);
                    const modality = getDeliveryModality(order);
                    const totalUnits = (order.items || []).reduce((acc, i) => acc + i.quantity, 0);
                    const daysInPatio = getDaysInPatio(order);
                    const isReady = op === "listo_en_bodega";
                    const isCommitted = op === "por_producir";
                    const assignedDriver = order.driver?.full_name || order.driver_name;
                    const isEnRuta = order.delivery_status === "en_ruta";

                    const handleDeleteOrder = async (order: Order) => {
    const shortId = order.id.slice(-6).toUpperCase();
    const clientName = order.customer?.name || "Cliente";
    if (
      !window.confirm(
        `¿Estás seguro de eliminar definitivamente el pedido #${shortId} de "${clientName}"?\n\nEsta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    const res = await supabaseSync.pushChangeDetailed("orders", "delete", undefined, order.id);
    if (!res.success) {
      window.alert(`No se pudo eliminar el pedido en Supabase:\n\n${res.error || "Error desconocido"}`);
      return;
    }
    store.deleteOrder(order.id, true);
    loadData();
  };

  return (
                      <tr key={order.id} className="hover:bg-slate-50/80 transition-colors">
                        {/* Folio & Estado de Fabricación */}
                        <td className="p-3.5 align-top">
                          <div className="font-mono text-slate-800 font-bold text-xs">
                            #{order.id.slice(-6).toUpperCase()}
                          </div>
                          <div className="mt-1.5 flex flex-col items-start gap-1">
                            {isReady && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                <span>🟢</span>
                                <span>Producido / Listo en Patio</span>
                              </span>
                            )}
                            {isCommitted && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                <span>🟠</span>
                                <span>Comprometido / En Producción</span>
                              </span>
                            )}
                            {op === "entregado" && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Entregado</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Cliente & Contacto */}
                        <td className="p-3.5 align-top">
                          <div className="font-bold text-slate-900">
                            {order.customer?.name || "Cliente General"}
                          </div>
                          {order.contact_phone ? (
                            <div className="flex items-center gap-1 text-slate-500 text-[11px] mt-0.5">
                              <Phone className="w-3 h-3 text-slate-400" />
                              <span>{order.contact_phone}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[10px]">Sin teléfono</span>
                          )}
                        </td>

                        {/* Carga de Ladrillos */}
                        <td className="p-3.5 align-top">
                          <div className="font-bold text-slate-800 flex items-center gap-1">
                            <PackageOpen className="w-3.5 h-3.5 text-orange-500 shrink-0" />
                            <span>{totalUnits.toLocaleString("es-BO")} un.</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 max-w-[190px] truncate">
                            {(order.items || [])
                              .map((i) => `${i.quantity.toLocaleString("es-BO")} ${i.brick_type?.name || "Ladrillo"}`)
                              .join(" · ")}
                          </div>
                        </td>

                        {/* Modalidad & Logística (Adaptada por modalidad) */}
                        <td className="p-3.5 align-top max-w-[240px] space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {modality === "exportacion" ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-purple-100 text-purple-800 border border-purple-300">
                                <Globe2 className="w-3 h-3" />
                                <span>EXPORTACIÓN • Admin</span>
                              </span>
                            ) : modality === "obra" ? (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-100 text-indigo-700">
                                Puesto en Obra
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-200 text-slate-700">
                                Puesto en Fábrica
                              </span>
                            )}

                            {order.vehicle_plate && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px] font-bold border border-slate-200">
                                {order.vehicle_plate}
                              </span>
                            )}
                          </div>

                          {/* Detalle por modalidad */}
                          {modality === "fabrica" && (
                            <div className="text-slate-500 text-[11px]">Retiro directo en planta</div>
                          )}

                          {modality === "obra" && (
                            <>
                              <div
                                className="text-slate-700 text-[11px] truncate flex items-center gap-1"
                                title={order.delivery_address || "Dirección de obra no especificada"}
                              >
                                <MapPin className="w-3 h-3 text-rose-500 shrink-0" />
                                <span className="truncate">{order.delivery_address || "Sin dirección"}</span>
                              </div>
                              {assignedDriver ? (
                                <div className="text-[11px] text-slate-700 font-medium flex items-center gap-1">
                                  <Truck className="w-3 h-3 text-indigo-500 shrink-0" />
                                  <span className="truncate">{assignedDriver}</span>
                                </div>
                              ) : (
                                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                  <AlertTriangle className="w-3 h-3" />
                                  <span>Sin chofer asignado</span>
                                </div>
                              )}
                            </>
                          )}

                          {modality === "exportacion" && (
                            <>
                              <div
                                className="text-slate-700 text-[11px] truncate flex items-center gap-1"
                                title={order.delivery_address || "Destino no especificado"}
                              >
                                <MapPin className="w-3 h-3 text-purple-600 shrink-0" />
                                <span className="truncate">{order.delivery_address || "Destino por definir"}</span>
                              </div>
                              {assignedDriver && (
                                <div className="text-[11px] text-slate-600 flex items-center gap-1">
                                  <Truck className="w-3 h-3 text-purple-500 shrink-0" />
                                  <span className="truncate">{assignedDriver}</span>
                                </div>
                              )}
                              {order.export_doc_number && (
                                <div className="text-[10px] font-mono text-purple-800 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 inline-flex items-center gap-1">
                                  <FileText className="w-3 h-3" />
                                  <span>Doc: {order.export_doc_number}</span>
                                </div>
                              )}
                            </>
                          )}
                        </td>

                        {/* Columna 5: Control de Patio / Ruta (en pestaña Listas en Patio) */}
                        {activeTab === "listos" && (
                          <td className="p-3.5 align-top space-y-1.5">
                            {modality === "fabrica" && (
                              <>
                                <div>
                                  {daysInPatio <= 3 ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                      <Clock className="w-3 h-3" />
                                      <span>{daysInPatio} {daysInPatio === 1 ? "día" : "días"} en patio</span>
                                    </span>
                                  ) : daysInPatio <= 7 ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                      <Clock className="w-3 h-3" />
                                      <span>Lleva {daysInPatio} días en patio</span>
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                                      <AlertTriangle className="w-3 h-3" />
                                      <span>Rezago crítico: {daysInPatio} días</span>
                                    </span>
                                  )}
                                </div>
                                <div>
                                  {order.notified_at ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                      <BellCheck className="w-3 h-3" />
                                      <span>Avisado el {formatShortDate(order.notified_at)}</span>
                                    </span>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleMarkNotified(order.id)}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 border border-slate-200 hover:border-amber-300 transition-colors"
                                      title="Registrar fecha de aviso al cliente para retiro"
                                    >
                                      <BellRing className="w-3 h-3" />
                                      <span>Marcar Avisado</span>
                                    </button>
                                  )}
                                </div>
                              </>
                            )}

                            {modality === "obra" && (
                              <div className="space-y-1">
                                {isEnRuta ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                                    <Navigation className="w-3 h-3" />
                                    <span>En Ruta a Obra</span>
                                  </span>
                                ) : assignedDriver ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                                    <Truck className="w-3 h-3" />
                                    <span>Chofer Asignado</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                    <Clock className="w-3 h-3" />
                                    <span>Pendiente de Asignación</span>
                                  </span>
                                )}
                                <div className="text-[10px] text-slate-400">
                                  Prog.:{" "}
                                  {order.delivery_date
                                    ? new Date(order.delivery_date).toLocaleDateString("es-BO")
                                    : "Por definir"}
                                </div>
                              </div>
                            )}

                            {modality === "exportacion" && (
                              <div className="space-y-1">
                                {isEnRuta ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200">
                                    <Navigation className="w-3 h-3" />
                                    <span>En Tránsito Exportación</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-800 border border-purple-200">
                                    <Globe2 className="w-3 h-3" />
                                    <span>Gestión Administración</span>
                                  </span>
                                )}
                                <div className="text-[10px] text-slate-400">
                                  {order.export_doc_number
                                    ? `Ref: ${order.export_doc_number}`
                                    : "Sin doc. exportación aún"}
                                </div>
                              </div>
                            )}
                          </td>
                        )}

                        {/* Columna 5: Planificación (Entregas Comprometidas) */}
                        {activeTab === "comprometidos" && (
                          <td className="p-3.5 align-top space-y-1">
                            <div className="flex items-center gap-1 text-slate-700 font-medium">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>
                                {order.delivery_date
                                  ? new Date(order.delivery_date).toLocaleDateString("es-BO")
                                  : "Fecha por definir"}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => openPlanModal(order)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 transition-colors"
                            >
                              <CalendarClock className="w-3 h-3" />
                              <span>
                                {order.driver_id || order.vehicle_plate
                                  ? "Editar Planificación"
                                  : "Pre-asignar Despacho"}
                              </span>
                            </button>
                          </td>
                        )}

                        {/* Columna 5: Confirmación (Historial Entregados) */}
                        {activeTab === "entregados" && (
                          <td className="p-3.5 align-top space-y-1">
                            <div className="flex items-center gap-1 text-slate-700 font-semibold">
                              <Calendar className="w-3.5 h-3.5 text-emerald-500" />
                              <span>
                                {order.delivered_at
                                  ? new Date(order.delivered_at).toLocaleDateString("es-BO")
                                  : order.delivery_date
                                  ? new Date(order.delivery_date).toLocaleDateString("es-BO")
                                  : "Confirmado"}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                              <UserCheck className="w-3 h-3 text-slate-400" />
                              <span>{order.pickup_person || assignedDriver || "Retiro en planta"}</span>
                            </div>
                          </td>
                        )}

                        {/* Columna 6: Salida / Acciones adaptadas por modalidad */}
                        <td className="py-3.5 px-4 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5 flex-nowrap">
                            {isReady && modality === "fabrica" && (
                              <button
                                type="button"
                                onClick={() => openFabricaModal(order)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs flex items-center gap-1.5 transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Confirmar Retiro</span>
                              </button>
                            )}

                            {isReady && modality === "obra" && (
                              <button
                                type="button"
                                onClick={() => openObraModal(order)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs flex items-center gap-1.5 transition-colors"
                              >
                                <Truck className="w-3.5 h-3.5" />
                                <span>Asignar Chofer / Despachar</span>
                              </button>
                            )}

                            {isReady && modality === "exportacion" && (
                              <button
                                type="button"
                                onClick={() => openExportModal(order)}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-purple-700 hover:bg-purple-600 text-white shadow-xs flex items-center gap-1.5 transition-colors"
                              >
                                <Globe2 className="w-3.5 h-3.5" />
                                <span>Gestionar Exportación / Despacho</span>
                              </button>
                            )}

                            {isCommitted && (
                              <button
                                type="button"
                                disabled
                                title="Disponible al finalizar producción"
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed flex items-center gap-1.5"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>
                                  {modality === "obra"
                                    ? "Asignar Chofer / Despachar"
                                    : modality === "exportacion"
                                    ? "Gestionar Exportación"
                                    : "Confirmar Retiro"}
                                </span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setDispatchOrder(order)}
                              title="Imprimir Guía de Despacho / Remito"
                              className="bg-slate-100 hover:bg-slate-200 text-slate-700 p-1.5 rounded-lg transition-colors shadow-2xs"
                            >
                              <Printer className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => sendWhatsAppNotification(order)}
                              title="Enviar Aviso / Hoja de Despacho por WhatsApp"
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 p-1.5 rounded-lg transition-colors shadow-2xs"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOrder(order)}
                              title="Eliminar Pedido"
                              className="bg-rose-50 hover:bg-rose-100 text-rose-600 p-1.5 rounded-lg transition-colors shadow-2xs cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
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

      {/* Modal 1: Confirmar Retiro (Puesto en Fábrica) */}
      {confirmFabricaOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Confirmar Retiro en Planta</h3>
                <p className="text-[11px] text-slate-500">
                  Pedido #{confirmFabricaOrder.id.slice(-6).toUpperCase()} · {confirmFabricaOrder.customer?.name || "Cliente"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmFabricaOrder(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFabricaSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Persona que retira *
                </label>
                <input
                  type="text"
                  required
                  value={pickupPerson}
                  onChange={(e) => setPickupPerson(e.target.value)}
                  placeholder="Ej: Juan Pérez (Cliente) / Retiro directo"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Placa / Vehículo del cliente (Opcional)
                </label>
                <input
                  type="text"
                  value={fabricaPlate}
                  onChange={(e) => setFabricaPlate(e.target.value.toUpperCase())}
                  placeholder="Ej: 4582-XYZ"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observación de salida (Opcional)
                </label>
                <input
                  type="text"
                  value={fabricaNotes}
                  onChange={(e) => setFabricaNotes(e.target.value)}
                  placeholder="Ej: Carga completa verificada en patio"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmFabricaOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg shadow-xs flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Confirmar Retiro</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Vista Pantalla Completa: Asignar Chofer / Despachar (Puesto en Obra) respetando menú izquierdo */}
      {obraOrder && (
        <div className="p-6">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 w-full overflow-hidden animate-in fade-in duration-150">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-indigo-50/70">
              <div>
                <h3 className="font-bold text-slate-900 text-base">Despacho Puesto en Obra</h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Pedido #{obraOrder.id.slice(-6).toUpperCase()} · {obraOrder.customer?.name || "Cliente"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setObraOrder(null)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-lg hover:bg-white transition cursor-pointer"
                title="Volver a Entregas"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleObraSubmit} className="p-6 space-y-5">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Dirección de Obra / Entrega
                  </span>
                  <span className="text-sm font-semibold text-slate-900">
                    {obraOrder.delivery_address?.trim() ? obraOrder.delivery_address : "Sin dirección registrada"}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Chofer de Planta
                  </label>
                  <select
                    value={obraDriverId}
                    onChange={(e) => setObraDriverId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="">Seleccionar chofer de planta (o escribir externo)...</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.full_name}
                      </option>
                    ))}
                  </select>
                </div>

                {!obraDriverId && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nombre Chofer Externo (Opcional)
                    </label>
                    <input
                      type="text"
                      value={obraDriverName}
                      onChange={(e) => setObraDriverName(e.target.value)}
                      placeholder="Ej: Transportista externo"
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Placa / Vehículo
                  </label>
                  <input
                    type="text"
                    value={obraPlate}
                    onChange={(e) => setObraPlate(e.target.value.toUpperCase())}
                    placeholder="Ej: 4582-XYZ"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Estado del Flujo en Obra
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setObraFlowStatus("programado")}
                    className={`py-2.5 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      obraFlowStatus === "programado"
                        ? "bg-amber-50 border-amber-500 text-amber-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    Pendiente / Asignado
                  </button>
                  <button
                    type="button"
                    onClick={() => setObraFlowStatus("en_ruta")}
                    className={`py-2.5 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      obraFlowStatus === "en_ruta"
                        ? "bg-blue-50 border-blue-500 text-blue-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    En Ruta a Obra
                  </button>
                  <button
                    type="button"
                    onClick={() => setObraFlowStatus("entregado")}
                    className={`py-2.5 px-3 rounded-lg text-xs font-bold border transition cursor-pointer ${
                      obraFlowStatus === "entregado"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    Entregado en Obra
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observaciones (Opcional)
                </label>
                <input
                  type="text"
                  value={obraNotes}
                  onChange={(e) => setObraNotes(e.target.value)}
                  placeholder="Ej: Salió camión con guía firmada"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-4 flex justify-end gap-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setObraOrder(null)}
                  className="px-5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 border border-slate-200 rounded-lg bg-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-xs cursor-pointer"
                >
                  {obraFlowStatus === "entregado" ? "Confirmar Entregado en Obra" : "Guardar Despacho"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Gestionar Exportación / Despacho */}
      {exportOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-purple-50">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900 text-sm">Gestionar Exportación</h3>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-200 text-purple-900">
                    Admin
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Pedido #{exportOrder.id.slice(-6).toUpperCase()} · {exportOrder.delivery_address || "Destino"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExportOrder(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleExportSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chofer / Transportista Interno (Opcional)
                </label>
                <select
                  value={exportDriverId}
                  onChange={(e) => setExportDriverId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="">Transportista externo / por definir...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name}
                    </option>
                  ))}
                </select>
              </div>

              {!exportDriverId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre Chofer / Empresa Transportista
                  </label>
                  <input
                    type="text"
                    value={exportDriverName}
                    onChange={(e) => setExportDriverName(e.target.value)}
                    placeholder="Ej: Trans. Internacional Andina"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Placa / Camión
                  </label>
                  <input
                    type="text"
                    value={exportPlate}
                    onChange={(e) => setExportPlate(e.target.value.toUpperCase())}
                    placeholder="Ej: 4582-XYZ"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    N° Manifiesto / CRT / Factura
                  </label>
                  <input
                    type="text"
                    value={exportDocNumber}
                    onChange={(e) => setExportDocNumber(e.target.value)}
                    placeholder="Ej: CRT-00412"
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-purple-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Estado de Despacho
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setExportFlowStatus("programado")}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition ${
                      exportFlowStatus === "programado"
                        ? "bg-purple-50 border-purple-500 text-purple-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    Programado
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFlowStatus("en_ruta")}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition ${
                      exportFlowStatus === "en_ruta"
                        ? "bg-blue-50 border-blue-500 text-blue-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    En Tránsito
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportFlowStatus("entregado")}
                    className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition ${
                      exportFlowStatus === "entregado"
                        ? "bg-emerald-50 border-emerald-500 text-emerald-900"
                        : "bg-white border-slate-200 text-slate-600"
                    }`}
                  >
                    Entregado
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observaciones (Opcional)
                </label>
                <input
                  type="text"
                  value={exportNotes}
                  onChange={(e) => setExportNotes(e.target.value)}
                  placeholder="Ej: Documentación aduanera verificada"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExportOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-purple-700 hover:bg-purple-600 text-white rounded-lg shadow-xs"
                >
                  {exportFlowStatus === "entregado" ? "Confirmar Exportación Entregada" : "Guardar Gestión"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 4: Pre-asignar Despacho (para pedidos Comprometidos / Por Producir) */}
      {planOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Pre-asignar Planificación de Despacho</h3>
                <p className="text-[11px] text-slate-500">
                  Pedido #{planOrder.id.slice(-6).toUpperCase()} · En espera de producción
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlanOrder(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePlanSubmit} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Fecha Estimada de Despacho
                </label>
                <input
                  type="date"
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chofer Pre-asignado (Opcional)
                </label>
                <select
                  value={planDriverId}
                  onChange={(e) => setPlanDriverId(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Sin asignar aún...</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Placa / Vehículo Previsto (Opcional)
                </label>
                <input
                  type="text"
                  value={planPlate}
                  onChange={(e) => setPlanPlate(e.target.value.toUpperCase())}
                  placeholder="Ej: 4582-XYZ"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPlanOrder(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg shadow-xs"
                >
                  Guardar Planificación
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Imprimir Guía de Despacho & Remito */}
      {dispatchOrder && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4 print:p-0 print:bg-white print:backdrop-blur-none">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg max-h-[95vh] flex flex-col animate-in fade-in zoom-in duration-200 print:shadow-none print:border-none print:w-full print:max-w-none print:max-h-none print:block">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50 shrink-0 print:hidden">
              <h3 className="font-bold text-slate-800">Guía de Despacho & Entrega</h3>
              <button onClick={() => setDispatchOrder(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-8 space-y-6 print:space-y-3 text-slate-800 overflow-y-auto print:overflow-visible print:p-4 print:text-sm" id="print-dispatch">
              <div className="text-center space-y-1 border-b pb-4 print:pb-2">
                <h2 className="text-2xl print:text-xl font-black">INCEGUA S.R.L.</h2>
                <p className="text-sm print:text-xs text-slate-600">Fábrica de Ladrillos - Control de Despachos</p>
                <h3 className="text-xl print:text-lg font-bold mt-2 print:mt-1 tracking-wide text-orange-950">
                  GUÍA DE DESPACHO & ENTREGA
                </h3>
                <p className="font-mono text-sm print:text-xs">#{dispatchOrder.id.slice(-6).toUpperCase()}</p>
              </div>

              <div className="space-y-2 print:space-y-1 text-sm print:text-xs">
                <p>
                  <span className="font-bold">Fecha de Emisión:</span>{" "}
                  {new Date(dispatchOrder.created_at || "").toLocaleDateString("es-BO")}
                </p>
                <p>
                  <span className="font-bold">Cliente:</span>{" "}
                  {customers.find((c) => c.id === dispatchOrder.customer_id)?.name}
                </p>
                {dispatchOrder.contact_phone && (
                  <p>
                    <span className="font-bold">Teléfono de Contacto:</span> {dispatchOrder.contact_phone}
                  </p>
                )}
                <p>
                  <span className="font-bold">Modalidad:</span>{" "}
                  {dispatchOrder.delivery_type === "obra" || dispatchOrder.delivery_type === "envio"
                    ? "Puesto en Obra"
                    : dispatchOrder.delivery_type === "exportacion"
                    ? "Exportación"
                    : "Puesto en Fábrica"}
                </p>
                {dispatchOrder.delivery_address && (
                  <p>
                    <span className="font-bold">Destino / Dirección:</span> {dispatchOrder.delivery_address}
                  </p>
                )}
                {(dispatchOrder.driver_id || dispatchOrder.driver_name) && (
                  <p>
                    <span className="font-bold">Chofer / Transporte:</span>{" "}
                    {employees.find((e) => e.id === dispatchOrder.driver_id)?.full_name ||
                      dispatchOrder.driver_name}
                  </p>
                )}
                {dispatchOrder.pickup_person && (
                  <p>
                    <span className="font-bold">Retirado por:</span> {dispatchOrder.pickup_person}
                  </p>
                )}
                {dispatchOrder.vehicle_plate && (
                  <p>
                    <span className="font-bold">Placa / Vehículo:</span> {dispatchOrder.vehicle_plate}
                  </p>
                )}
                {dispatchOrder.export_doc_number && (
                  <p>
                    <span className="font-bold">Doc. Exportación:</span> {dispatchOrder.export_doc_number}
                  </p>
                )}
                <p>
                  <span className="font-bold">Fecha Programada:</span>{" "}
                  {dispatchOrder.delivery_date
                    ? new Date(dispatchOrder.delivery_date).toLocaleDateString("es-BO")
                    : "Inmediata"}
                </p>
              </div>

              {/* Tabla de Ladrillos */}
              <table className="w-full text-sm print:text-xs text-left border-t border-b py-2 print:py-1">
                <thead>
                  <tr className="border-b">
                    <th className="py-2 print:py-1">Producto / Ladrillo</th>
                    <th className="py-2 print:py-1 text-right">Cant. Despachada</th>
                  </tr>
                </thead>
                <tbody>
                  {(dispatchOrder.items || []).map((item, idx) => {
                    const brick = brickTypes.find((b) => b.id === item.brick_type_id);
                    const handleDeleteOrder = async (order: Order) => {
    const shortId = order.id.slice(-6).toUpperCase();
    const clientName = order.customer?.name || "Cliente";
    if (
      !window.confirm(
        `¿Estás seguro de eliminar definitivamente el pedido #${shortId} de "${clientName}"?\n\nEsta acción no se puede deshacer.`
      )
    ) {
      return;
    }
    const res = await supabaseSync.pushChangeDetailed("orders", "delete", undefined, order.id);
    if (!res.success) {
      window.alert(`No se pudo eliminar el pedido en Supabase:\n\n${res.error || "Error desconocido"}`);
      return;
    }
    store.deleteOrder(order.id, true);
    loadData();
  };

  return (
                      <tr key={idx} className="border-b border-slate-100">
                        <td className="py-2 print:py-1 font-medium">{brick?.name}</td>
                        <td className="py-2 print:py-1 text-right font-bold">{item.quantity.toLocaleString()} un.</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {dispatchOrder.notes && (
                <div className="text-xs print:text-[10px] bg-slate-50 p-2.5 rounded border border-slate-200">
                  <span className="font-bold">Observaciones:</span> {dispatchOrder.notes}
                </div>
              )}

              {/* Firmas de Conformidad */}
              <div className="pt-12 mt-6 print:pt-6 print:mt-4 border-t border-slate-300">
                <div className="flex flex-row justify-around gap-6 text-sm print:text-xs mb-8 print:mb-4">
                  <div className="flex flex-col items-center flex-1">
                    <div className="w-full max-w-[200px] border-b border-slate-600 mb-2"></div>
                    <p className="font-bold text-slate-800">Firma Chofer / Despacho</p>
                  </div>
                  <div className="flex flex-col items-center flex-1">
                    <div className="w-full max-w-[200px] border-b border-slate-600 mb-2"></div>
                    <p className="font-bold text-slate-800">Firma Recepción / Cliente</p>
                  </div>
                </div>

                <div className="border border-slate-300 rounded-lg p-3 text-xs print:text-[10px] space-y-3 bg-slate-50/50">
                  <p className="font-bold text-slate-800 border-b border-slate-200 pb-1 uppercase tracking-wider">
                    Constancia de Recepción
                  </p>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <span className="text-slate-600 font-semibold">Nombre de quien recepciona:</span>
                      <div className="border-b border-dotted border-slate-400 w-full h-4"></div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-600 font-semibold">Fecha y hora de entrega:</span>
                      <div className="border-b border-dotted border-slate-400 w-full h-4"></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="text-center text-xs print:text-[10px] mt-6 pt-4 border-t text-slate-500 font-medium">
                INCEGUA S.R.L. - Sistema de Gestión y Control de Entregas
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex justify-end space-x-3 bg-slate-50 shrink-0 print:hidden">
              <button
                onClick={() => setDispatchOrder(null)}
                className="px-4 py-2 text-sm text-slate-600 hover:text-slate-800 font-medium"
              >
                Cerrar
              </button>
              <button
                onClick={() => window.print()}
                className="px-5 py-2 text-sm bg-orange-600 hover:bg-orange-500 text-white font-semibold rounded-lg shadow-sm flex items-center gap-2"
              >
                <Printer className="w-4 h-4" />
                <span>Imprimir Guía</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
