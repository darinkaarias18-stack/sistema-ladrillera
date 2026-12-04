"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Factory,
  Boxes,
  ShoppingCart,
  Receipt,
  Wallet,
  ShieldCheck,
  Building2,
  ChevronDown,
  ChevronRight,
  Flame,
  Layers,
  CalendarDays,
  FileText,
  LogOut,
  Truck,
  Warehouse,
  FlameKindling,
  MessageSquareText,
  LayoutTemplate
} from "lucide-react";
import { UserRole } from "@/types/database.types";
import { useState, useEffect } from "react";
import { store } from "@/lib/store";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_ROLE_MODULES } from "@/lib/modules-config";
import { canAccessRoute } from "@/lib/role-validator";
import { getCurrentUserSession } from "@/actions/auth";

interface SubNavItem {
  name: string;
  href: string;
  icon: any;
}

interface NavItem {
  name: string;
  href?: string;
  icon: any;
  allowedRoles: UserRole[];
  subItems?: SubNavItem[];
}

const NAV_ITEMS: NavItem[] = [
  {
    name: "Dashboard",
    href: "/",
    icon: LayoutDashboard,
    allowedRoles: ["superadmin", "admin", "cajero", "entrega_recepcion", "ing_produccion", "produccion", "ventas"],
  },
  {
    name: "Empleados",
    icon: Users,
    allowedRoles: ["superadmin", "admin", "ing_produccion", "produccion"],
    subItems: [
      {
        name: "Nómina",
        href: "/empleados",
        icon: Users,
      },
      {
        name: "Asistencia",
        href: "/empleados/asistencia",
        icon: CalendarDays,
      },
      {
        name: "Planillas",
        href: "/planillas",
        icon: Receipt,
      },
      {
        name: "Finiquito",
        href: "/empleados/finiquito",
        icon: FileText,
      }
    ],
  },
  {
    name: "Producción",
    icon: Factory,
    allowedRoles: ["superadmin", "admin", "ing_produccion", "entrega_recepcion", "produccion", "ventas"],
    subItems: [
      {
        name: "Vaciados",
        href: "/produccion",
        icon: Flame,
      },
      {
        name: "Ingreso y salida de hornos",
        href: "/produccion/hornos",
        icon: FlameKindling,
      },
      {
        name: "Inventario",
        href: "/inventario",
        icon: Boxes,
      },
      {
        name: "Catálogo de Productos",
        href: "/produccion/catalogo",
        icon: Layers,
      },
    ],
  },
  {
    name: "Pedidos & Entregas",
    icon: Truck,
    allowedRoles: ["superadmin", "admin", "cajero", "entrega_recepcion", "ventas"],
    subItems: [
      {
        name: "Clientes",
        href: "/ventas/clientes",
        icon: Users,
      },
      {
        name: "Pedidos",
        href: "/ventas/pedidos",
        icon: FileText,
      },
      {
        name: "Entregas",
        href: "/entregas",
        icon: Truck,
      }
    ]
  },
  {
    name: "Libro de Compra y Venta",
    href: "/caja",
    icon: Wallet,
    allowedRoles: ["superadmin", "admin", "cajero", "ventas"],
  },
  {
    name: "Plantillas ERP",
    href: "/plantillas-erp",
    icon: LayoutTemplate,
    allowedRoles: ["superadmin", "admin", "cajero", "entrega_recepcion", "ing_produccion", "produccion", "ventas"],
  },
  {
    name: "Gestión de Usuarios",
    href: "/admin/usuarios",
    icon: ShieldCheck,
    allowedRoles: ["superadmin", "admin"],
  },
  {
    name: "Logs de Auditoría",
    href: "/admin/auditoria",
    icon: FileText,
    allowedRoles: ["superadmin"],
  },
  {
    name: "Observaciones del Cliente",
    href: "/admin/observaciones",
    icon: MessageSquareText,
    allowedRoles: ["superadmin"],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();
  const [currentRole, setCurrentRoleState] = useState<UserRole>(store.getCurrentRole());
  const [realSessionRole, setRealSessionRole] = useState<UserRole | null>(null);
  const [allowedModules, setAllowedModules] = useState<string[]>([]);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [openMenus, setOpenMenus] = useState<Record<string, boolean>>({
    Producción: true,
    Empleados: true,
    "Pedidos & Entregas": true,
  });

  useEffect(() => {
    const saved = localStorage.getItem("erp_sidebar_collapsed");
    if (saved === "true") {
      setIsCollapsed(true);
    }
    const handleToggle = () => {
      setIsCollapsed((prev) => {
        const next = !prev;
        localStorage.setItem("erp_sidebar_collapsed", String(next));
        return next;
      });
    };
    window.addEventListener("erp_toggle_sidebar", handleToggle);
    return () => window.removeEventListener("erp_toggle_sidebar", handleToggle);
  }, []);

  const toggleMenu = (name: string) => {
    if (isCollapsed) {
      setIsCollapsed(false);
      localStorage.setItem("erp_sidebar_collapsed", "false");
      setOpenMenus((prev) => ({ ...prev, [name]: true }));
      return;
    }
    setOpenMenus((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const handleRoleChange = (role: UserRole) => {
    store.setCurrentRole(role);
    setCurrentRoleState(role);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_role_changed", { detail: role }));
    }
    // Si está en /admin/auditoria o /admin/observaciones y no es superadmin, redirigir al dashboard
    if ((pathname.startsWith("/admin/auditoria") || pathname.startsWith("/admin/observaciones")) && role !== "superadmin") {
      router.push("/");
    } else if (pathname.startsWith("/admin") && role !== "superadmin" && role !== "admin") {
      router.push("/");
    }
  };

  useEffect(() => {
    const fetchUserRole = async () => {
      try {
        const session = await getCurrentUserSession();
        if (session && session.role) {
          setRealSessionRole(session.role);
          handleRoleChange(session.role);
          if (session.role === "superadmin" || session.role === "admin") {
            // SuperAdmin y Admin tienen acceso irrestricto a los módulos operativos
            setAllowedModules([]);
          } else if (session.allowedModules && session.allowedModules.length > 0) {
            setAllowedModules(session.allowedModules);
          }
        }
      } catch (err) {
        console.warn("No se pudo obtener rol de sesión en Sidebar, usando rol actual:", err);
      }
    };
    fetchUserRole();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    NAV_ITEMS.forEach((item) => {
      if (item.subItems) {
        const isActive = item.subItems.some((sub) =>
          sub.href === "/produccion" || sub.href === "/empleados" || sub.href === "/ventas" || sub.href === "/entregas"
            ? pathname === sub.href
            : pathname.startsWith(sub.href)
        );
        if (isActive) {
          setOpenMenus((prev) => ({ ...prev, [item.name]: true }));
        }
      }
    });
  }, [pathname]);

  const isPathAllowed = (href?: string) => {
    if (!href) return true;
    return canAccessRoute(currentRole, href, allowedModules);
  };

  return (
    <aside
      className={`${
        isCollapsed ? "w-20" : "w-64"
      } bg-slate-900 text-slate-100 flex flex-col justify-between border-r border-slate-800 shadow-xl h-screen overflow-y-auto transition-all duration-300 ease-in-out shrink-0 print:hidden`}
    >
      <div>
        {/* Brand Header */}
        <div
          className={`${
            isCollapsed ? "p-4 justify-center" : "p-5 space-x-3"
          } border-b border-slate-800 flex items-center`}
        >
          <div className="w-10 h-10 rounded-xl brick-gradient flex items-center justify-center text-white shadow-lg shadow-orange-950/50 shrink-0">
            <Building2 className="w-6 h-6" />
          </div>
          {!isCollapsed && (
            <div className="overflow-hidden">
              <h1 className="font-bold text-lg leading-tight tracking-tight text-white whitespace-nowrap">
                INCEGUA S.R.L.
              </h1>
              <p className="text-xs text-orange-400 font-medium whitespace-nowrap">ERP de Operaciones</p>
            </div>
          )}
        </div>

        {/* Navigation Links */}
        <nav className="p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            // Si es la sección desplegable
            if (item.subItems) {
              const visibleSubItems = item.subItems.filter((sub) => isPathAllowed(sub.href));
              if (visibleSubItems.length === 0) return null;

              const isActive = visibleSubItems.some((sub) =>
                sub.href === "/produccion" || sub.href === "/empleados" || sub.href === "/ventas" || sub.href === "/entregas"
                  ? pathname === sub.href
                  : pathname.startsWith(sub.href)
              );
              const isOpen = openMenus[item.name];
              const Icon = item.icon;

              return (
                <div key={item.name} className="space-y-1">
                  <button
                    onClick={() => toggleMenu(item.name)}
                    title={isCollapsed ? item.name : undefined}
                    className={`w-full flex items-center ${
                      isCollapsed ? "justify-center px-2" : "justify-between px-3.5"
                    } py-2.5 rounded-lg text-sm font-medium transition-all duration-200 cursor-pointer ${
                      isActive
                        ? "bg-orange-600/20 text-orange-400 font-bold border border-orange-500/30"
                        : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                    }`}
                  >
                    <div className={`flex items-center ${isCollapsed ? "" : "space-x-3"}`}>
                      <Icon className={`w-5 h-5 shrink-0 ${isActive ? "text-orange-400" : "text-slate-400"}`} />
                      {!isCollapsed && <span>{item.name}</span>}
                    </div>
                    {!isCollapsed &&
                      (isOpen ? (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      ))}
                  </button>

                  {/* Sub-items desplegables */}
                  {!isCollapsed && isOpen && (
                    <div className="pl-4 space-y-1 pt-0.5">
                      {visibleSubItems.map((sub) => {
                        const isSubActive =
                          sub.href === "/produccion" || sub.href === "/empleados" || sub.href === "/ventas" || sub.href === "/entregas"
                            ? pathname === sub.href
                            : pathname.startsWith(sub.href);
                        const SubIcon = sub.icon;

                        return (
                          <Link
                            key={sub.href}
                            href={sub.href}
                            className={`flex items-center space-x-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ${
                              isSubActive
                                ? "bg-orange-600 text-white shadow-xs font-bold"
                                : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                            }`}
                          >
                            <SubIcon className={`w-4 h-4 shrink-0 ${isSubActive ? "text-white" : "text-slate-400"}`} />
                            <span>{sub.name}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            }

            // Para items normales (sin subItems)
            if (item.href && !isPathAllowed(item.href)) return null;

            const isActive = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href!));
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href!}
                title={isCollapsed ? item.name : undefined}
                className={`flex items-center ${
                  isCollapsed ? "justify-center px-2" : "space-x-3 px-3.5"
                } py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? "bg-orange-600 text-white shadow-md shadow-orange-950/40"
                    : "text-slate-300 hover:bg-slate-800/80 hover:text-white"
                }`}
              >
                <Icon className={`w-5 h-5 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
                {!isCollapsed && <span>{item.name}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Role Switcher Sandbox footer (Solo visible para SuperAdmin real) */}
      {realSessionRole === "superadmin" && (
      <div className={`${isCollapsed ? "p-3 flex justify-center" : "p-4"} border-t border-slate-800 bg-slate-950/60`}>
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => {
              setIsCollapsed(false);
              localStorage.setItem("erp_sidebar_collapsed", "false");
            }}
            title="Simulador de Rol (Ampliar menú)"
            className="p-2 rounded-lg text-orange-400 hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5" />
          </button>
        ) : (
          <>
            <div className="flex items-center space-x-2 text-xs font-semibold text-slate-400 mb-2 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-orange-400" />
              <span>Simulador de Rol (RLS)</span>
            </div>
            <select
              value={currentRole}
              onChange={(e) => handleRoleChange(e.target.value as UserRole)}
              className="w-full bg-slate-900 border border-slate-700 text-slate-200 text-xs rounded-lg px-2.5 py-2 focus:ring-2 focus:ring-orange-500 focus:outline-none"
            >
              <option value="superadmin">👑 SuperAdmin (Todo)</option>
              <option value="admin">🏢 Admin de Planta</option>
              <option value="ing_produccion">📐 Ing. de Producción</option>
              <option value="produccion">🏗️ Producción (Operario)</option>
              <option value="entrega_recepcion">🚚 Entrega y Despacho</option>
              <option value="cajero">💰 Cajero / Tesorería</option>
              <option value="ventas">📈 Ventas</option>
            </select>
          </>
        )}
      </div>
      )}
    </aside>
  );
}
