"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/layout/header";
import { PageHeroBanner } from "@/components/layout/PageHeroBanner";
import { getCurrentUserSession } from "@/actions/auth";
import {
  WIN7_PALETTES,
  Win7PaletteId,
  applyWin7Theme,
  getStoredWin7Theme,
} from "@/lib/win7-themes";
import {
  CheckCircle2,
  Monitor,
  Palette,
  RotateCcw,
  Building2,
} from "lucide-react";

export default function PlantillasErpPage() {
  const router = useRouter();
  const [selectedPalette, setSelectedPalette] = useState<Win7PaletteId>("softfire-claro");
  const [authorized, setAuthorized] = useState<boolean>(false);

  useEffect(() => {
    setSelectedPalette(getStoredWin7Theme());
    getCurrentUserSession().then((session) => {
      if (!session || session.role !== "superadmin") {
        router.replace("/");
        return;
      }
      setAuthorized(true);
    });
  }, [router]);

  if (!authorized) {
    return null;
  }

  const palette = WIN7_PALETTES.find((p) => p.id === selectedPalette) || WIN7_PALETTES[0];
  const isLightTheme = palette.id === "claro-oficina" || palette.id === "softfire-claro";

  const handleSelectPalette = (id: Win7PaletteId) => {
    setSelectedPalette(id);
    applyWin7Theme(id);
  };

  return (
    <div className="flex flex-col min-h-full" style={{ backgroundColor: palette.pageBg, color: "#0f172a" }}>
      <Header title="Plantillas ERP" />

      <div className="p-4 md:p-6 space-y-6 max-w-7xl w-full mx-auto">
        {/* Banner informativo de compatibilidad Windows 7 */}
        <PageHeroBanner
          badge="HEX / RGB Puro · Aplicado a todo el ERP"
          badgeIcon={<Monitor className="w-3.5 h-3.5" />}
          title="Plantillas ERP — Paletas Globales para Windows 7"
          description="Al seleccionar una paleta de tonos compatible con Windows 7 (Chrome 109 y Firefox 115 ESR), el tema se aplica automáticamente a todo el sistema ERP y se guarda en este equipo."
          actions={
            <button
              type="button"
              onClick={() => handleSelectPalette("terracota")}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold cursor-pointer shrink-0 bg-white text-orange-700 hover:bg-orange-50 shadow-md transition"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restaurar Original</span>
            </button>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Selector de paletas que se aplican a todo el ERP */}
          <div
            className="lg:col-span-5 rounded-xl p-5"
            style={{ backgroundColor: "#ffffff", border: "1px solid #cbd5e1" }}
          >
            <div className="flex items-center gap-2 mb-4">
              <Palette className="w-4 h-4" style={{ color: palette.primary }} />
              <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: "#334155" }}>
                Paleta y Tonos del Sistema ERP
              </h2>
            </div>

            <div className="space-y-3">
              {WIN7_PALETTES.map((p) => {
                const isActive = p.id === selectedPalette;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPalette(p.id)}
                    className="w-full text-left p-3.5 rounded-lg flex items-center justify-between gap-3 cursor-pointer"
                    style={{
                      backgroundColor: isActive ? p.softBg : "#f8fafc",
                      border: isActive ? `2px solid ${p.primary}` : "1px solid #cbd5e1",
                    }}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className="w-6 h-6 rounded"
                          style={{ backgroundColor: p.sidebarBg, border: "1px solid #0f172a" }}
                          title="Barra lateral"
                        />
                        <span
                          className="w-6 h-6 rounded"
                          style={{ backgroundColor: p.primary, border: "1px solid #0f172a" }}
                          title="Color principal"
                        />
                        <span
                          className="w-6 h-6 rounded"
                          style={{ backgroundColor: p.swatch3 || p.softBg, border: `1px solid ${p.swatch3 ? "#0F172A" : p.softBorder}` }}
                          title={p.swatch3 ? "Texto principal" : "Fondo suave"}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate" style={{ color: "#0f172a" }}>
                          {p.name}
                        </div>
                        <div className="text-xs truncate" style={{ color: "#475569" }}>
                          {p.description}
                        </div>
                      </div>
                    </div>
                    {isActive && (
                      <span
                        className="inline-flex items-center gap-1 text-xs font-bold px-2 py-0.5 rounded shrink-0"
                        style={{ backgroundColor: p.primary, color: "#ffffff" }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Activa
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Vista previa de cómo luce la paleta en el ERP */}
          <div
            className="lg:col-span-7 rounded-xl p-5"
            style={{ backgroundColor: "#ffffff", border: "1px solid #cbd5e1" }}
          >
            <h2 className="text-sm font-bold uppercase tracking-wide mb-4" style={{ color: "#334155" }}>
              Vista Previa en el Sistema ERP ({palette.name})
            </h2>

            <div
              className="rounded-lg overflow-hidden flex"
              style={{ border: "1px solid #cbd5e1", minHeight: "290px", backgroundColor: palette.pageBg }}
            >
              {/* Mini Sidebar */}
              <div
                className="w-44 p-3 flex flex-col gap-2 shrink-0"
                style={{
                  backgroundColor: palette.sidebarBg,
                  borderRight: `1px solid ${palette.sidebarBorder}`,
                  color: isLightTheme ? "#0F172A" : "#f8fafc",
                }}
              >
                <div className="flex items-center gap-2 pb-2" style={{ borderBottom: `1px solid ${palette.sidebarBorder}` }}>
                  <div
                    className="w-7 h-7 rounded flex items-center justify-center shrink-0"
                    style={{
                      background: `linear-gradient(135deg, ${palette.primary} 0%, ${palette.primaryDark} 100%)`,
                      color: "#ffffff",
                    }}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-bold truncate" style={{ color: isLightTheme ? "#0F172A" : "#ffffff" }}>
                    INCEGUA S.R.L.
                  </div>
                </div>
                <div
                  className="px-2.5 py-1.5 rounded text-xs font-semibold"
                  style={
                    isLightTheme
                      ? {
                          backgroundColor: palette.softBg,
                          color: palette.accentText,
                          border: `1px solid ${palette.softBorder}`,
                        }
                      : {
                          backgroundColor: palette.primary,
                          color: "#ffffff",
                        }
                  }
                >
                  Dashboard
                </div>
                <div className="px-2.5 py-1.5 rounded text-xs" style={{ color: isLightTheme ? "#64748B" : "#cbd5e1" }}>
                  Producción
                </div>
                <div className="px-2.5 py-1.5 rounded text-xs" style={{ color: isLightTheme ? "#64748B" : "#cbd5e1" }}>
                  Pedidos &amp; Entregas
                </div>
                <div className="px-2.5 py-1.5 rounded text-xs" style={{ color: isLightTheme ? "#64748B" : "#cbd5e1" }}>
                  Libro Compra/Venta
                </div>
              </div>

              {/* Mini Contenido */}
              <div className="flex-1 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold" style={{ color: "#0f172a" }}>
                    Panel Operativo
                  </div>
                  <span
                    className="text-xs font-semibold px-2.5 py-1 rounded"
                    style={{
                      backgroundColor: palette.primary,
                      color: palette.headerText,
                    }}
                  >
                    Acción Principal
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div
                    className="p-3 rounded-lg"
                    style={{
                      backgroundColor: "#ffffff",
                      border: "1px solid #cbd5e1",
                    }}
                  >
                    <div className="text-xs font-semibold" style={{ color: "#64748b" }}>
                      Producción Diaria
                    </div>
                    <div className="text-lg font-bold mt-1" style={{ color: palette.primaryDark }}>
                      18,500 uds
                    </div>
                  </div>
                  <div
                    className="p-3 rounded-lg"
                    style={{
                      backgroundColor: palette.softBg,
                      border: `1px solid ${palette.softBorder}`,
                    }}
                  >
                    <div className="text-xs font-semibold" style={{ color: palette.accentText }}>
                      Estado Windows 7
                    </div>
                    <div className="text-lg font-bold mt-1" style={{ color: "#0f172a" }}>
                      100% Nítido
                    </div>
                  </div>
                </div>

                <div
                  className="rounded-lg overflow-hidden"
                  style={{ border: "1px solid #cbd5e1", backgroundColor: "#ffffff" }}
                >
                  <div
                    className="px-3 py-2 text-xs font-bold"
                    style={{ backgroundColor: palette.primary, color: "#ffffff" }}
                  >
                    Resumen de Registro (HEX {palette.primary.toUpperCase()})
                  </div>
                  <div className="px-3 py-2 text-xs flex justify-between" style={{ borderBottom: "1px solid #e2e8f0" }}>
                    <span>Ladrillo 6H Normal 1ra</span>
                    <span className="font-semibold" style={{ color: palette.accentText }}>Bs 4,800.00</span>
                  </div>
                  <div className="px-3 py-2 text-xs flex justify-between" style={{ backgroundColor: palette.softBg }}>
                    <span>Ladrillo 6H Cuadrado 1ra</span>
                    <span className="font-semibold" style={{ color: palette.accentText }}>Bs 2,175.00</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
