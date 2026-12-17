"use client";

import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { store } from "@/lib/store";
import { Customer, CityDiscount } from "@/types/database.types";
import { useEffect, useState } from "react";
import { Plus, Users, X, Phone, MapPin, Percent, Settings2, CheckCircle2, Tag, Building2, Trash2, Pencil } from "lucide-react";
import { useForm } from "react-hook-form";
import { canEditOrDelete } from "@/lib/role-validator";
import { getCurrentUserSession } from "@/actions/auth";
import { supabaseSync } from "@/lib/supabase-sync";

interface CustomerInput {
  name: string;
  tax_id: string;
  phone: string;
  address: string;
  city: string;
  department: string;
}

export default function ClientesPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [cityDiscounts, setCityDiscounts] = useState<CityDiscount[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDiscountModalOpen, setIsDiscountModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [currentUserRole, setCurrentUserRole] = useState<string>("superadmin");

  // Formulario de nuevo/editar descuento por ciudad
  const [discountForm, setDiscountForm] = useState({
    city: "",
    discount_percentage: 5,
    description: "",
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<CustomerInput>({
    defaultValues: {
      name: "",
      tax_id: "",
      phone: "",
      address: "",
      city: "Santa Cruz",
      department: "",
    },
  });

  const selectedCity = watch("city");

  const loadData = () => {
    let list = store.getCustomers();
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.tax_id && c.tax_id.toLowerCase().includes(q)) ||
          (c.phone && c.phone.toLowerCase().includes(q)) ||
          (c.address && c.address.toLowerCase().includes(q)) ||
          (c.city && c.city.toLowerCase().includes(q))
      );
    }
    list.sort((a, b) => {
      if (a.created_at && b.created_at) {
        return b.created_at.localeCompare(a.created_at);
      }
      return 0;
    });
    setCustomers(list);
    setCityDiscounts(store.getCityDiscounts());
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

    const handleCustomersUpdated = () => {
      loadData();
    };

    window.addEventListener("erp_role_changed", handleRoleChanged);
    window.addEventListener("erp_customers_updated", handleCustomersUpdated);
    window.addEventListener("erp_sync_completed", handleCustomersUpdated);
    return () => {
      window.removeEventListener("erp_role_changed", handleRoleChanged);
      window.removeEventListener("erp_customers_updated", handleCustomersUpdated);
      window.removeEventListener("erp_sync_completed", handleCustomersUpdated);
    };
  }, [search]);

  const allowEditOrDelete =
    canEditOrDelete(currentUserRole) ||
    currentUserRole?.toLowerCase() === "entrega_recepcion";

  const openCreateModal = () => {
    setEditingCustomer(null);
    const discounts = store.getCityDiscounts();
    setCityDiscounts(discounts);
    reset({
      name: "",
      tax_id: "",
      phone: "",
      address: "",
      city: discounts[0]?.city || "Otra Ciudad",
      department: "",
    });
    setIsModalOpen(true);
  };

  const openEditModal = (cust: Customer) => {
    if (!allowEditOrDelete) return;
    setEditingCustomer(cust);
    setCityDiscounts(store.getCityDiscounts());
    setValue("name", cust.name);
    setValue("tax_id", cust.tax_id || "");
    setValue("phone", cust.phone || "");
    setValue("address", cust.address || "");
    setValue("city", cust.city || "Santa Cruz");
    setValue("department", cust.department || "");
    setIsModalOpen(true);
  };

  const handleDeleteCustomer = async (cust: Customer) => {
    if (!allowEditOrDelete) return;

    const hasOrders = store
      .getOrders()
      .some((o) => o.customer_id === cust.id || o.customer?.id === cust.id);
    const hasSales = store
      .getSales()
      .some((s) => s.customer_id === cust.id || s.customer?.id === cust.id);

    if (hasOrders || hasSales) {
      window.alert(
        `No se puede eliminar al cliente "${cust.name}" porque tiene pedidos, entregas o ventas asociadas en el historial. Esto preserva la integridad contable.`
      );
      return;
    }

    if (window.confirm(`¿Estás seguro de eliminar al cliente "${cust.name}"? Esta acción no se puede deshacer.`)) {
      const res = await supabaseSync.pushChangeDetailed("customers", "delete", undefined, cust.id);
      if (!res.success) {
        window.alert(`No se pudo eliminar al cliente en Supabase:\n\n${res.error || "Error desconocido"}`);
        return;
      }
      store.deleteCustomer(cust.id, true);
      loadData();
    }
  };

  const onSubmit = async (data: CustomerInput) => {
    if (isSaving) return;
    setIsSaving(true);

    const payload = {
      name: data.name,
      tax_id: data.tax_id?.trim() || undefined,
      phone: data.phone,
      address: data.address,
      city: data.city || "Santa Cruz",
      department: data.department?.trim() || undefined,
    };

    try {
      if (editingCustomer) {
        const res = await supabaseSync.pushChangeDetailed(
          "customers",
          "update",
          payload,
          editingCustomer.id
        );
        if (!res.success && res.code) {
          window.alert(`No se pudo actualizar el cliente en Supabase:\n\n${res.error || "Error desconocido"}`);
          return;
        }
        store.updateCustomer(
          editingCustomer.id,
          (res.record as Partial<Customer>) || payload,
          true
        );
      } else {
        const newId =
          typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : undefined;
        const newCustPayload = {
          ...payload,
          ...(newId ? { id: newId } : {}),
          created_at: new Date().toISOString(),
        };
        const res = await supabaseSync.pushChangeDetailed(
          "customers",
          "insert",
          newCustPayload,
          newId
        );
        if (!res.success && res.code) {
          window.alert(`No se pudo registrar el cliente en Supabase:\n\n${res.error || "Error desconocido"}`);
          return;
        }
        const savedRecord = (res.record as Customer | undefined) || newCustPayload;
        store.addCustomer(savedRecord, true);
      }

      setIsModalOpen(false);
      setEditingCustomer(null);
      reset({
        name: "",
        tax_id: "",
        phone: "",
        address: "",
        city: "Santa Cruz",
        department: "",
      });
      loadData();
    } finally {
      setIsSaving(false);
    }
  };

  // Guardar descuento por ciudad
  const handleSaveDiscount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!discountForm.city.trim()) {
      alert("Por favor ingresa el nombre de la ciudad.");
      return;
    }
    const saved = store.saveCityDiscount(
      discountForm.city.trim(),
      Number(discountForm.discount_percentage),
      discountForm.description.trim()
    );
    if (isModalOpen) {
      setValue("city", saved.city);
    }
    setDiscountForm({ city: "", discount_percentage: 5, description: "" });
    loadData();
  };

  const handleDeleteDiscount = async (id: string) => {
    if (window.confirm("¿Estás seguro de eliminar este descuento regional?")) {
      const res = await supabaseSync.pushChangeDetailed("city_discounts", "delete", undefined, id);
      if (!res.success) {
        window.alert(`No se pudo eliminar el descuento en Supabase:\n\n${res.error || "Error desconocido"}`);
        return;
      }
      store.deleteCityDiscount(id, true);
      loadData();
    }
  };

  const pageSize = 10;
  const paginated = customers.slice((page - 1) * pageSize, page * pageSize);
  const totalPages = Math.ceil(customers.length / pageSize) || 1;

  // Descuento aplicable a la ciudad actualmente seleccionada en el formulario de cliente
  const currentCityDiscount = store.getDiscountForCity(selectedCity);

  return (
    <>
      <Header title="Gestión de Clientes" />

      <div className={isDiscountModalOpen || isModalOpen ? "hidden" : "p-6 space-y-6"}>
        <PageHeroBanner
          badge="Gestión Comercial"
          badgeIcon={<Users className="w-3.5 h-3.5" />}
          title="Directorio de Clientes"
          description="Administra la base de datos de clientes, empresas constructoras y ferreterías con asignación de ciudad y descuentos comerciales regionales aplicados al generar pedidos."
          actions={
            <>
              <button
                onClick={() => setIsDiscountModalOpen(true)}
                className="flex items-center space-x-2 bg-slate-800 hover:bg-slate-700 text-white px-4 py-2.5 rounded-xl font-semibold text-xs transition shadow-md border border-slate-700 cursor-pointer"
              >
                <Percent className="w-4 h-4 text-emerald-400" />
                <span>Configurar Descuentos por Ciudad</span>
              </button>

              <button
                onClick={openCreateModal}
                className="inline-flex items-center space-x-2 bg-white text-orange-700 hover:bg-orange-50 font-bold px-5 py-2.5 rounded-xl shadow-md transition-all transform active:scale-95 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-5 h-5" />
                <span>Registrar Cliente</span>
              </button>
            </>
          }
        />

        {/* Tabla Toolbar & Contenido */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <DataTableToolbar onSearch={setSearch} placeholder="Buscar por nombre, NIT/CI, ciudad o teléfono..." />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                  <th className="p-3.5">Cliente / Razón Social</th>
                  <th className="p-3.5">Teléfono / Celular</th>
                  <th className="p-3.5">Dirección</th>
                  <th className="p-3.5">Ciudad</th>
                  {allowEditOrDelete && (
                    <th className="p-3.5 text-right">Acciones</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.length === 0 ? (
                  <tr>
                    <td colSpan={allowEditOrDelete ? 5 : 4} className="p-8 text-center text-slate-400">
                      No se encontraron clientes.
                    </td>
                  </tr>
                ) : (
                  paginated.map((cust) => {
                    const cityName = cust.city || "Santa Cruz";
                    const discountPct = store.getDiscountForCity(cityName);

                    return (
                      <tr key={cust.id} className="hover:bg-slate-50">
                        <td className="p-3.5 font-bold text-slate-900 flex items-center space-x-2.5">
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold flex items-center justify-center text-xs shrink-0">
                            {cust.name.charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <span className="block">{cust.name}</span>
                            <span className="text-[11px] font-normal font-mono text-slate-500 block">
                              {cust.tax_id ? `NIT: ${cust.tax_id}` : "Sin NIT"}
                            </span>
                          </div>
                        </td>
                        <td className="p-3.5 text-slate-600">
                          {cust.phone ? (
                            <div className="flex items-center space-x-1.5">
                              <Phone className="w-3.5 h-3.5 text-slate-400" />
                              <span>{cust.phone}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">No registrado</span>
                          )}
                        </td>
                        <td className="p-3.5 text-slate-600 max-w-xs truncate">
                          {cust.address ? (
                            <div className="flex items-center space-x-1.5" title={cust.address}>
                              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate">{cust.address}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 italic">No registrada</span>
                          )}
                        </td>
                        {/* COLUMNA CIUDAD (CON DESCUENTO REGIONAL ASOCIADO) */}
                        <td className="p-3.5 text-slate-700">
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-slate-900">{cityName}</span>
                            {discountPct > 0 ? (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300"
                                title={`Descuento automático del ${discountPct}% en pedidos`}
                              >
                                <Tag className="w-3 h-3 mr-1 text-emerald-600" />
                                -{discountPct}% desc.
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-slate-400 bg-slate-100">
                                Tarifa base
                              </span>
                            )}
                          </div>
                        </td>
                        {allowEditOrDelete && (
                          <td className="p-3.5 text-right">
                            <div className="flex items-center justify-end space-x-1.5">
                              <button
                                onClick={() => openEditModal(cust)}
                                className="p-1.5 text-slate-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors cursor-pointer"
                                title="Editar Cliente"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleDeleteCustomer(cust)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                                title="Eliminar Cliente"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <DataTablePagination
            page={page}
            totalPages={totalPages}
            totalItems={customers.length}
            onPageChange={setPage}
          />
        </div>
      </div>

      {/* MODAL 1: REGISTRAR / EDITAR CLIENTE EN PANTALLA COMPLETA */}
      {isModalOpen && !isDiscountModalOpen && (
        <div className="w-full flex-1 bg-white flex flex-col animate-in fade-in duration-150">
          <div className="sticky top-16 z-10 px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-900 text-white shrink-0">
            <div className="flex items-center space-x-2.5">
              <Users className="w-5 h-5 text-orange-400" />
              <h3 className="font-bold text-sm">
                {editingCustomer ? "Editar Datos del Cliente" : "Registrar Nuevo Cliente"}
              </h3>
            </div>
            <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800 transition cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="p-5 sm:p-8 max-w-4xl w-full mx-auto text-xs flex-1">
            <div className="bg-slate-50/70 p-5 sm:p-6 rounded-2xl border border-slate-200 space-y-6">
              {/* Sección 1: Identificación y Contacto */}
              <div className="space-y-4">
                <div className="pb-2.5 border-b border-slate-200">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Identificación y Contacto
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Información fiscal y de contacto del cliente o empresa constructora.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1.5">Nombre Completo o Razón Social *</label>
                    <input
                      {...register("name", { required: "El nombre es obligatorio" })}
                      type="text"
                      placeholder="Ej. Constructora Norte S.A."
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                    />
                    {errors.name && <p className="text-red-500 text-xs mt-1">{errors.name.message}</p>}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">NIT / CI</label>
                    <input
                      {...register("tax_id")}
                      type="text"
                      placeholder="Ej. 1020304050"
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-mono bg-white focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Teléfono / Celular</label>
                    <input
                      {...register("phone")}
                      type="text"
                      placeholder="Ej. 78912345"
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* Sección 2: Dirección y Tarifa Regional */}
              <div className="space-y-4">
                <div className="pb-2.5 border-b border-slate-200">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Ubicación y Tarifa Regional
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Define la dirección de entrega y la ciudad para aplicar descuentos automáticos.
                  </p>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">Dirección</label>
                  <input
                    {...register("address")}
                    type="text"
                    placeholder="Ej. Av. Panamericana #123"
                    className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="font-bold text-slate-700">Ciudad de Entrega / Despacho *</label>
                      <button
                        type="button"
                        onClick={() => setIsDiscountModalOpen(true)}
                        className="text-[11px] font-semibold text-orange-600 hover:text-orange-700 hover:underline cursor-pointer"
                      >
                        + Gestionar Descuentos
                      </button>
                    </div>
                    <select
                      {...register("city", { required: "La ciudad es obligatoria" })}
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-orange-500 bg-white cursor-pointer"
                    >
                      {cityDiscounts
                        .filter((cd) => cd.active !== false)
                        .map((cd) => (
                          <option key={cd.id} value={cd.city}>
                            {cd.city} {cd.discount_percentage > 0 ? `(${cd.discount_percentage}% de descuento)` : "(Tarifa base)"}
                          </option>
                        ))}
                      {editingCustomer?.city &&
                        editingCustomer.city !== "Otra Ciudad" &&
                        !cityDiscounts.some(
                          (cd) => cd.active !== false && cd.city.toLowerCase() === editingCustomer.city?.toLowerCase()
                        ) && (
                          <option value={editingCustomer.city}>{editingCustomer.city}</option>
                        )}
                      <option value="Otra Ciudad">Otra Ciudad...</option>
                    </select>

                    {currentCityDiscount > 0 ? (
                      <div className="mt-2 p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>
                          Esta ciudad cuenta con un <strong>{currentCityDiscount}% de descuento automático</strong> en sus pedidos.
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-400 mt-1.5">Tarifa base estándar sin descuento regional.</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5">Ubicación</label>
                    <input
                      type="text"
                      {...register("department")}
                      placeholder="Ej. Zona Norte, Parque Industrial, etc."
                      className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={() => setIsModalOpen(false)}
                  className="px-6 py-2.5 text-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-7 py-2.5 text-sm bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-lg shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {isSaving
                    ? "Guardando..."
                    : editingCustomer
                      ? "Guardar Cambios"
                      : "Guardar Cliente"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: CONFIGURACIÓN DE DESCUENTOS POR CIUDAD EN PANTALLA COMPLETA */}
      {isDiscountModalOpen && (
        <div className="w-full flex-1 bg-white flex flex-col animate-in fade-in duration-150">
          <div className="sticky top-16 z-10 px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-gradient-to-r from-slate-900 to-indigo-950 text-white shrink-0">
            <div className="flex items-center space-x-2.5">
              <Percent className="w-5 h-5 text-emerald-400" />
              <div>
                <h3 className="font-bold text-sm">Descuentos Comerciales por Ciudad</h3>
                <p className="text-[11px] text-slate-300">
                  Define el % de descuento por flete/zona que se aplicará automáticamente al generar pedidos.
                </p>
              </div>
            </div>
            <button
              onClick={() => setIsDiscountModalOpen(false)}
              className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 transition cursor-pointer"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="p-6 max-w-6xl w-full mx-auto flex-1 flex flex-col gap-6 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Columna Izquierda: Formulario */}
              <form onSubmit={handleSaveDiscount} className="lg:col-span-5 p-5 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                <h4 className="font-bold text-slate-800 flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                  <Plus className="w-4 h-4 text-orange-600" />
                  <span>Agregar o Actualizar Descuento de Ciudad</span>
                </h4>

                <div className="space-y-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Nombre de la Ciudad *</label>
                    <input
                      type="text"
                      placeholder="Ej. Montero, Warnes..."
                      value={discountForm.city}
                      onChange={(e) => setDiscountForm({ ...discountForm, city: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white font-semibold"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Porcentaje de Descuento (%) *</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={discountForm.discount_percentage}
                      onChange={(e) => setDiscountForm({ ...discountForm, discount_percentage: Number(e.target.value) })}
                      className="w-full px-3 py-2 border border-emerald-300 rounded-lg text-xs bg-white font-mono font-bold text-emerald-800"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Descripción / Motivo (Opcional)</label>
                    <input
                      type="text"
                      placeholder="Ej. Descuento regional por volumen de transporte"
                      value={discountForm.description}
                      onChange={(e) => setDiscountForm({ ...discountForm, description: e.target.value })}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold shadow-xs cursor-pointer flex items-center space-x-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Guardar Descuento</span>
                  </button>
                </div>
              </form>

              {/* Columna Derecha: Lista actual de descuentos configurados */}
              <div className="lg:col-span-7 space-y-3">
                <h4 className="font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                  Ciudades con Descuento Configurado ({cityDiscounts.length})
                </h4>

                <div className="border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 bg-white">
                  {cityDiscounts.map((cd) => (
                    <div key={cd.id} className="p-3.5 bg-white hover:bg-slate-50 flex items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center space-x-2">
                          <Building2 className="w-4 h-4 text-slate-400 shrink-0" />
                          <span className="font-bold text-slate-800 text-xs">{cd.city}</span>
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            cd.discount_percentage > 0
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : "bg-slate-100 text-slate-600 border border-slate-200"
                          }`}>
                            {cd.discount_percentage > 0 ? `${cd.discount_percentage}% de descuento` : "Tarifa base (0%)"}
                          </span>
                        </div>
                        {cd.description && (
                          <p className="text-[11px] text-slate-400 mt-0.5 ml-6">{cd.description}</p>
                        )}
                      </div>

                      {allowEditOrDelete && (
                        <div className="flex items-center space-x-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDiscountForm({
                                city: cd.city,
                                discount_percentage: cd.discount_percentage,
                                description: cd.description || "",
                              });
                            }}
                            className="px-2.5 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded text-[11px] font-semibold cursor-pointer"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDiscount(cd.id)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setIsDiscountModalOpen(false)}
                className="px-5 py-2 bg-slate-800 text-white rounded-lg text-xs font-bold hover:bg-slate-900 cursor-pointer"
              >
                Listo / Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
