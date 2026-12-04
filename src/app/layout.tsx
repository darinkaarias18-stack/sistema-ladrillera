import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { Win7ThemeProvider } from "@/components/theme/Win7ThemeProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://www.incegua.com"
  ),
  title: "ERP Fábrica de Ladrillos - Sistema de Gestión de Operaciones",
  description: "ERP integral para producción, vaciados diarios, inventarios, ventas y planillas a destajo para fábrica de ladrillos.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" data-erp-theme="softfire-claro" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full bg-slate-50 text-slate-900 font-sans">
        <Win7ThemeProvider />
        {children}
      </body>
    </html>
  );
}
