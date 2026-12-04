export type Win7PaletteId =
  | "terracota"
  | "claro-oficina"
  | "softfire-claro";

export interface Win7Palette {
  id: Win7PaletteId;
  name: string;
  description: string;
  primary: string;
  primaryDark: string;
  softBg: string;
  softBorder: string;
  headerText: string;
  accentText: string;
  sidebarBg: string;
  sidebarBorder: string;
  pageBg: string;
  swatch3?: string;
}

export const WIN7_THEME_STORAGE_KEY = "erp_win7_theme";
export const DEFAULT_WIN7_THEME: Win7PaletteId = "softfire-claro";

export const WIN7_PALETTES: Win7Palette[] = [
  {
    id: "terracota",
    name: "Terracota Industrial (Original)",
    description: "Paleta clásica INCEGUA en HEX sólido (#C85A32)",
    primary: "#c85a32",
    primaryDark: "#a63f1a",
    softBg: "#fff7ed",
    softBorder: "#fdba74",
    headerText: "#ffffff",
    accentText: "#9a3412",
    sidebarBg: "#0f172a",
    sidebarBorder: "#1e293b",
    pageBg: "#f8fafc",
  },
  {
    id: "claro-oficina",
    name: "Claro Oficina (Alto Contraste Win7)",
    description: "Fondo blanco nítido con textos oscuros para máxima lectura (#0284C7)",
    primary: "#0284C7",
    primaryDark: "#0369A1",
    softBg: "#E0F2FE",
    softBorder: "#0284C7",
    headerText: "#FFFFFF",
    accentText: "#0369A1",
    sidebarBg: "#FFFFFF",
    sidebarBorder: "#CBD5E1",
    pageBg: "#F1F5F9",
    swatch3: "#0F172A",
  },
  {
    id: "softfire-claro",
    name: "SoftFire Claro (Azul Real Win7)",
    description: "Interfaz blanca ultra nítida con acentos azul real y texto negro (#2563EB)",
    primary: "#2563EB",
    primaryDark: "#1D4ED8",
    softBg: "#EFF6FF",
    softBorder: "#BFDBFE",
    headerText: "#FFFFFF",
    accentText: "#2563EB",
    sidebarBg: "#FFFFFF",
    sidebarBorder: "#E2E8F0",
    pageBg: "#F8FAFC",
    swatch3: "#0F172A",
  },
];

export function isValidWin7PaletteId(value: string | null): value is Win7PaletteId {
  return WIN7_PALETTES.some((p) => p.id === value);
}

export function getStoredWin7Theme(): Win7PaletteId {
  if (typeof window === "undefined") return DEFAULT_WIN7_THEME;
  const stored = localStorage.getItem(WIN7_THEME_STORAGE_KEY);
  return isValidWin7PaletteId(stored) ? stored : DEFAULT_WIN7_THEME;
}

export function applyWin7Theme(paletteId: Win7PaletteId): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(WIN7_THEME_STORAGE_KEY, paletteId);
  if (paletteId === "terracota") {
    document.documentElement.removeAttribute("data-erp-theme");
  } else {
    document.documentElement.setAttribute("data-erp-theme", paletteId);
  }
}
