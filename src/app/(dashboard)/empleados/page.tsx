"use client";

import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { DataTableToolbar } from "@/components/data-table/data-table-toolbar";
import { DataTablePagination } from "@/components/data-table/data-table-pagination";
import { store } from "@/lib/store";
import { Employee, ContractType, PayFrequency } from "@/types/database.types";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, UserCheck, DollarSign, Calendar, FileText, CheckCircle2, X, Trash2, Pencil, Calculator, ArrowLeft } from "lucide-react";
import { deleteEmployeeAction } from "@/actions/employees";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { employeeSchema, EmployeeInput } from "@/lib/validations/employee.schema";
import { formatDistanceToNowStrict, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { canEditOrDelete } from "@/lib/role-validator";
import { getCurrentUserSession } from "@/actions/auth";

export default function EmpleadosPage() {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [currentUserRole, setCurrentUserRole] = useState<string>("superadmin");

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<EmployeeInput>({
    resolver: zodResolver(employeeSchema),
    defaultValues: {
      fullName: "",
      documentId: "",
      phone: "",
      position: "Moldeador",
      hireDate: new Date().toISOString().split("T")[0],
      contractType: "destajo",
      payFrequency: "semanal",
      baseSalary: 0,
      ratePerThousand: 150,
      antiquityBonusPct: 0,
      frontierBonus: 0,
      active: true,
    },
  });

  const contractTypeWatch = watch("contractType");

  const loadData = () => {
    setEmployees(store.getEmployees(search));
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

    const handleRoleChanged = (e: Event) => {
      const customEv = e as CustomEvent<string>;
      const newRole = customEv?.detail || store.getCurrentRole();
      setCurrentUserRole(newRole);
    };

    const handleEmployeesUpdated = () => {
      setEmployees(store.getEmployees(search));
    };

    window.addEventListener("erp_role_changed", handleRoleChanged);
    window.addEventListener("erp_employees_updated", handleEmployeesUpdated);
    window.addEventListener("erp_sync_completed", handleEmployeesUpdated);
    return () => {
      window.removeEventListener("erp_role_changed", handleRoleChanged);
      window.removeEventListener("erp_employees_updated", handleEmployeesUpdated);
      window.removeEventListener("erp_sync_completed", handleEmployeesUpdated);
    };
  }, [search]);

  const allowEditOrDelete = canEditOrDelete(currentUserRole);

  const onSubmit = (data: EmployeeInput) => {
    store.addEmployee({
      full_name: data.fullName,
      document_id: data.documentId,
      phone: data.phone?.trim() || undefined,
      position: data.position,
      hire_date: data.hireDate,
      contract_type: data.contractType,
      pay_frequency: data.payFrequency,
      base_salary: data.baseSalary,
      rate_per_thousand: data.ratePerThousand,
      antiquity_bonus_pct: data.antiquityBonusPct,
      frontier_bonus: data.frontierBonus,
      active: data.active,
    });
    setIsModalOpen(false);
    reset();
    loadData();
  };

  const [employeeToDelete, setEmployeeToDelete] = useState<Employee | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Estado Modal Editar Ficha
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [editPhone, setEditPhone] = useState("");
  const [editPosition, setEditPosition] = useState("");
  const [editBaseSalary, setEditBaseSalary] = useState<number>(0);
  const [editContractType, setEditContractType] = useState<ContractType>("fijo");
  const [editRatePerThousand, setEditRatePerThousand] = useState<number>(150);
  const [editPayFrequency, setEditPayFrequency] = useState<PayFrequency>("mensual");
  const [editAntiquityBonusPct, setEditAntiquityBonusPct] = useState<number>(0);
  const [editFrontierBonus, setEditFrontierBonus] = useState<number>(0);
  const [editActive, setEditActive] = useState<boolean>(true);

  const openEditModal = (emp: Employee) => {
    setEditingEmployee(emp);
    setEditPhone(emp.phone || "");
    setEditPosition(emp.position);
    setEditBaseSalary(emp.base_salary || 0);
    setEditContractType(emp.contract_type);
    setEditRatePerThousand(emp.rate_per_thousand || 150);
    setEditPayFrequency(emp.pay_frequency);
    setEditAntiquityBonusPct(emp.antiquity_bonus_pct || 0);
    setEditFrontierBonus(emp.frontier_bonus || 0);
    setEditActive(emp.active);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEmployee || !editPosition.trim()) return;
    store.updateEmployee(editingEmployee.id, {
      phone: editPhone.trim() || undefined,
      position: editPosition.trim(),
      base_salary: Number(editBaseSalary) || 0,
      contract_type: editContractType,
      rate_per_thousand: editContractType === "destajo" ? Number(editRatePerThousand) || 0 : 0,
      pay_frequency: editPayFrequency,
      antiquity_bonus_pct: Number(editAntiquityBonusPct) || 0,
      frontier_bonus: Number(editFrontierBonus) || 0,
      active: editActive,
    });
    setEditingEmployee(null);
    loadData();
  };

  const confirmDelete = async () => {
    if (!employeeToDelete || !allowEditOrDelete) return;
    setIsDeleting(true);
    try {
      const res = await deleteEmployeeAction(employeeToDelete.id);
      if (!res?.success) {
        window.alert(
          `No se pudo eliminar al empleado "${employeeToDelete.full_name}":\n\n${res?.error || "Error al eliminar en Supabase."}`
        );
        return;
      }
      store.deleteEmployee(employeeToDelete.id, true);
      setEmployeeToDelete(null);
      loadData();
    } catch (e) {
      console.error(e);
      window.alert("Error de red o del servidor al intentar eliminar el empleado en Supabase.");
    } finally {
      setIsDeleting(false);
    }
  };

  const pageSize = 10;
  const paginated = employees.slice((page - 1) * pageSize, page * pageSize);
  const totalPages = Math.ceil(employees.length / pageSize) || 1;

  const calculateAntiquity = (dateString: string) => {
    try {
      const date = parseISO(dateString);
      return formatDistanceToNowStrict(date, { locale: es, addSuffix: false });
    } catch (e) {
      return "Desconocido";
    }
  };

  return (
    <>
      <Header title="Gestión de Empleados & Operarios" />

      <div className="p-6 space-y-6">
        {!isModalOpen ? (
          <>
        {/* Banner informativo de modalidades */}
        <PageHeroBanner
          badge="Modalidades de Contratación"
          badgeIcon={<UserCheck className="w-3.5 h-3.5" />}
          title="Modalidades de Trabajo en Fábrica"
          description={
            <>
              El personal a <span className="font-bold">DESTAJO</span> (ej: Maestros Moldeadores) liquida su planilla semanalmente según los ladrillos producidos. El personal <span className="font-bold">FIJO</span> cobra según Haber Básico mensual + bonos.
            </>
          }
          actions={
            <button
              id="btn-registrar-empleado"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center space-x-2 bg-white text-orange-700 hover:bg-orange-50 font-bold px-5 py-2.5 rounded-xl shadow-md transition-all transform active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-5 h-5" />
              <span>Registrar Empleado</span>
            </button>
          }
        />

        {/* Tabla Toolbar & Contenido */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200">
            <DataTableToolbar onSearch={setSearch} placeholder="Buscar por nombre, CI o cargo..." />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                  <th className="p-3.5">Empleado</th>
                  <th className="p-3.5">CI</th>
                  <th className="p-3.5">Cargo</th>
                  <th className="p-3.5">Ingreso & Antigüedad</th>
                  <th className="p-3.5">Tipo Contrato</th>
                  <th className="p-3.5">Frecuencia Pago</th>
                  <th className="p-3.5 text-right">Sueldo</th>
                  <th className="p-3.5 text-center">Estado</th>
                  <th className="p-3.5 text-center">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginated.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50">
                    <td className="p-3.5 font-bold text-slate-900 flex items-center space-x-2.5">
                      <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-700 font-bold flex items-center justify-center text-xs shrink-0">
                        {emp.full_name.charAt(0)}
                      </div>
                      <div>
                        <span>{emp.full_name}</span>
                        {emp.phone && (
                          <div className="text-[11px] font-normal text-slate-500">Tel: {emp.phone}</div>
                        )}
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-slate-600">{emp.document_id}</td>
                    <td className="p-3.5 text-slate-700 font-medium">{emp.position}</td>
                    <td className="p-3.5">
                      <div className="text-slate-800 font-medium">
                        {new Date(emp.hire_date).toLocaleDateString("es-BO")}
                      </div>
                      <div className="text-[10px] text-slate-500 font-semibold mt-0.5">
                        {calculateAntiquity(emp.hire_date)} en la empresa
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase ${
                          emp.contract_type === "destajo"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {emp.contract_type}
                      </span>
                    </td>
                    <td className="p-3.5 capitalize text-slate-600">{emp.pay_frequency}</td>
                    <td className="p-3.5 text-right font-bold text-slate-900">
                      {emp.contract_type === "destajo" ? (
                        <span className="text-amber-700">
                          Bs. {Number(emp.rate_per_thousand ?? 0).toFixed(2)}
                        </span>
                      ) : (
                        <span className="text-slate-800">
                          Bs. {Number(emp.base_salary ?? 0).toLocaleString("es-BO", { minimumFractionDigits: 2 })}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          emp.active ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
                        }`}
                      >
                        {emp.active ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(emp)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 bg-slate-100 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 rounded-lg transition cursor-pointer"
                          title={`Editar ficha de ${emp.full_name}`}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Editar Ficha</span>
                        </button>
                        {emp.active && (
                          <Link
                            href={`/empleados/finiquito?emp=${emp.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-orange-800 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg transition"
                            title={`Calcular Finiquito de ${emp.full_name}`}
                          >
                            <Calculator className="w-3.5 h-3.5" />
                            <span>Calcular Finiquito</span>
                          </Link>
                        )}
                        {allowEditOrDelete && (
                          <button
                            id={`btn-delete-${emp.id}`}
                            type="button"
                            onClick={() => setEmployeeToDelete(emp)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer inline-flex items-center justify-center"
                            title={`Eliminar a ${emp.full_name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <DataTablePagination
            page={page}
            totalPages={totalPages}
            totalItems={employees.length}
            onPageChange={setPage}
          />
        </div>
          </>
        ) : (
          /* Vista Completa para Registrar Nuevo Empleado (respetando el menú lateral) */
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden animate-in fade-in duration-200">
            <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-900 text-white">
              <div>
                <h3 className="font-bold text-xl text-white">Registrar Nuevo Empleado</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                  Completa los datos personales, modalidad de contrato y esquema salarial del trabajador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-medium border border-slate-700 transition cursor-pointer self-start sm:self-auto"
              >
                <ArrowLeft className="w-4 h-4" />
                Volver a Lista
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmit)}>
              <div className="p-6 space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Columna Izquierda: Datos Personales y Contrato */}
                  <div className="lg:col-span-7 bg-slate-50/70 p-5 rounded-xl border border-slate-200 space-y-4">
                    <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-200">
                      Datos Personales y Contrato
                    </h4>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Nombre Completo *</label>
                        <input
                          {...register("fullName")}
                          type="text"
                          placeholder="Ej. Angel M. Torres"
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                        />
                        {errors.fullName && <p className="text-red-500 text-xs mt-1">{errors.fullName.message}</p>}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">CI *</label>
                        <input
                          {...register("documentId")}
                          type="text"
                          placeholder="CI-4589211"
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                        />
                        {errors.documentId && <p className="text-red-500 text-xs mt-1">{errors.documentId.message}</p>}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Número de Contacto</label>
                        <input
                          {...register("phone")}
                          type="tel"
                          placeholder="Ej. 76543210"
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Cargo u Ocupación *</label>
                        <input
                          {...register("position")}
                          type="text"
                          placeholder="Ej: Maestro Moldeador"
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                        />
                        {errors.position && <p className="text-red-500 text-xs mt-1">{errors.position.message}</p>}
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de Contrato</label>
                        <select
                          {...register("contractType")}
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        >
                          <option value="destajo">Destajo</option>
                          <option value="fijo">Fijo</option>
                          <option value="temporal">Temporal</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">Frecuencia de Pago</label>
                        <select
                          {...register("payFrequency")}
                          className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500 cursor-pointer"
                        >
                          <option value="semanal">Semanal</option>
                          <option value="mensual">Mensual</option>
                          <option value="quincenal">Quincenal</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Columna Derecha: Esquema Salarial y Bonos */}
                  <div className="lg:col-span-5 space-y-4">
                    {contractTypeWatch === "destajo" ? (
                      <div className="bg-amber-50/70 p-5 rounded-xl border border-amber-200 space-y-4">
                        <h4 className="text-xs font-bold text-amber-900 uppercase tracking-wider pb-2 border-b border-amber-200">
                          Esquema Salarial — Destajo
                        </h4>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-800 mb-1">
                              Sueldo (Bs.) *
                            </label>
                            <input
                              {...register("baseSalary", {
                                setValueAs: (v) => (v === "" || isNaN(v) ? 0 : Number(v)),
                              })}
                              type="number"
                              step="0.01"
                              placeholder="0.00"
                              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white font-semibold focus:ring-2 focus:ring-orange-500"
                            />
                            <span className="text-[11px] text-slate-500 block mt-1">Sueldo base fijo (opcional 0)</span>
                            {errors.baseSalary && <p className="text-red-500 text-xs mt-1">{errors.baseSalary.message}</p>}
                          </div>

                          <div>
                            <label className="block text-xs font-bold text-amber-900 mb-1">
                              Tarifa por Millar (Bs.) *
                            </label>
                            <input
                              {...register("ratePerThousand", {
                                setValueAs: (v) => (v === "" || isNaN(v) ? 0 : Number(v)),
                              })}
                              type="number"
                              step="0.01"
                              placeholder="150"
                              className="w-full px-3.5 py-2.5 border border-amber-300 rounded-lg text-sm bg-white font-bold text-amber-900 focus:ring-2 focus:ring-amber-500"
                            />
                            <span className="text-[11px] text-amber-700 block mt-1">Pago por cada 1,000 ladrillos</span>
                            {errors.ratePerThousand && <p className="text-red-500 text-xs mt-1">{errors.ratePerThousand.message}</p>}
                          </div>
                        </div>
                        <p className="text-xs text-amber-800 bg-amber-100/60 p-3 rounded-lg border border-amber-200 leading-relaxed">
                          ℹ️ El contrato al destajo computa el sueldo base más el total producido por millar en planta.
                        </p>
                      </div>
                    ) : (
                      <div className="bg-slate-50/70 p-5 rounded-xl border border-slate-200 space-y-4">
                        <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-200">
                          Esquema Salarial — Fijo / Temporal
                        </h4>
                        <div className="space-y-4">
                          <div>
                            <label className="block text-xs font-bold text-slate-800 mb-1">
                              Sueldo (Bs.) *
                            </label>
                            <input
                              {...register("baseSalary", {
                                setValueAs: (v) => (v === "" || isNaN(v) ? 0 : Number(v)),
                              })}
                              type="number"
                              step="0.01"
                              placeholder="3800"
                              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white font-semibold focus:ring-2 focus:ring-orange-500"
                            />
                            <span className="text-[11px] text-slate-500 block mt-1">Sueldo mensual fijo</span>
                            {errors.baseSalary && <p className="text-red-500 text-xs mt-1">{errors.baseSalary.message}</p>}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Bono Antigüedad (%)
                              </label>
                              <input
                                {...register("antiquityBonusPct", {
                                  setValueAs: (v) => (v === "" || isNaN(v) ? 0 : Number(v)),
                                })}
                                type="number"
                                step="0.01"
                                placeholder="5"
                                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                              />
                              <span className="text-[11px] text-slate-500 block mt-1">% por antigüedad</span>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 mb-1">
                                Bono Frontera (Bs.)
                              </label>
                              <input
                                {...register("frontierBonus", {
                                  setValueAs: (v) => (v === "" || isNaN(v) ? 0 : Number(v)),
                                })}
                                type="number"
                                step="0.01"
                                placeholder="200"
                                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-orange-500"
                              />
                              <span className="text-[11px] text-slate-500 block mt-1">Monto fijo en Bs.</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="px-6 py-4 border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 bg-slate-50">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-6 py-2.5 text-sm bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium rounded-lg cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-8 py-2.5 text-sm bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-lg shadow-sm cursor-pointer"
                >
                  Guardar Empleado
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Modal Editar Ficha de Empleado */}
      {editingEmployee && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h3 className="font-bold text-slate-800 text-sm">Editar Ficha de Empleado</h3>
                <p className="text-[11px] text-slate-500">
                  {editingEmployee.full_name} · CI: {editingEmployee.document_id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingEmployee(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Cargo u Ocupación *</label>
                  <input
                    type="text"
                    required
                    value={editPosition}
                    onChange={(e) => setEditPosition(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Número de Contacto</label>
                  <input
                    type="tel"
                    placeholder="Ej. 76543210"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Estado en Nómina</label>
                  <select
                    value={editActive ? "activo" : "inactivo"}
                    onChange={(e) => setEditActive(e.target.value === "activo")}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-semibold focus:ring-2 focus:ring-orange-500 bg-white"
                  >
                    <option value="activo">ACTIVO</option>
                    <option value="inactivo">INACTIVO</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Modalidad de Contrato</label>
                  <select
                    value={editContractType}
                    onChange={(e) => setEditContractType(e.target.value as ContractType)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                  >
                    <option value="fijo">FIJO</option>
                    <option value="destajo">DESTAJO</option>
                    <option value="temporal">TEMPORAL</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Frecuencia de Pago</label>
                  <select
                    value={editPayFrequency}
                    onChange={(e) => setEditPayFrequency(e.target.value as PayFrequency)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-orange-500 bg-white"
                  >
                    <option value="mensual">Mensual</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="semanal">Semanal</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Haber Básico (Bs.) *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editBaseSalary}
                    onChange={(e) => setEditBaseSalary(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono font-semibold focus:ring-2 focus:ring-orange-500"
                  />
                </div>

                {editContractType === "destajo" ? (
                  <div>
                    <label className="block text-xs font-semibold text-amber-800 mb-1">Tarifa por Millar (Bs.)</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={editRatePerThousand}
                      onChange={(e) => setEditRatePerThousand(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-amber-300 rounded-lg text-sm font-mono font-semibold focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Bono Antigüedad (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={editAntiquityBonusPct}
                      onChange={(e) => setEditAntiquityBonusPct(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                )}

                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Bono Frontera (Bs.)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editFrontierBonus}
                    onChange={(e) => setEditFrontierBonus(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm font-mono focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingEmployee(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-xs font-bold bg-orange-600 hover:bg-orange-500 text-white rounded-lg shadow-xs"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmación de Eliminación */}
      {employeeToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-red-50">
              <div className="flex items-center space-x-2 text-red-700 font-bold text-sm">
                <Trash2 className="w-4 h-4 text-red-600" />
                <span>Eliminar Empleado de Nómina</span>
              </div>
              <button
                onClick={() => setEmployeeToDelete(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-sm text-slate-700">
                ¿Estás seguro de que deseas eliminar a{" "}
                <span className="font-bold text-slate-900">{employeeToDelete.full_name}</span>{" "}
                ({employeeToDelete.position}) de la nómina?
              </p>
              <p className="text-xs text-slate-500">
                Esta acción removerá al empleado inmediatamente de la nómina y de las opciones de usuarios.
              </p>
            </div>
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end space-x-3">
              <button
                type="button"
                onClick={() => setEmployeeToDelete(null)}
                className="px-4 py-2 border border-slate-300 text-slate-700 rounded-lg font-medium text-xs hover:bg-white transition cursor-pointer"
              >
                Cancelar
              </button>
              <button
                id="btn-confirm-delete"
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-semibold text-xs shadow-sm transition cursor-pointer"
              >
                {isDeleting ? "Eliminando..." : "Eliminar Definitivamente"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
