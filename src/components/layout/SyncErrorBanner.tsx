"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

interface SyncErrorDetail {
  table?: string;
  action?: string;
  error: string;
  code?: string;
}

export function SyncErrorBanner() {
  const [alertData, setAlertData] = useState<SyncErrorDetail | null>(null);

  useEffect(() => {
    const handleSyncError = (event: Event) => {
      const customEvent = event as CustomEvent<SyncErrorDetail>;
      if (customEvent.detail?.error) {
        setAlertData(customEvent.detail);
      }
    };

    const handleSyncCompleted = () => {
      setAlertData(null);
    };

    window.addEventListener("erp_sync_error", handleSyncError);
    window.addEventListener("erp_sync_completed", handleSyncCompleted);
    return () => {
      window.removeEventListener("erp_sync_error", handleSyncError);
      window.removeEventListener("erp_sync_completed", handleSyncCompleted);
    };
  }, []);

  if (!alertData) return null;

  return (
    <div
      role="alert"
      className="fixed bottom-4 right-4 z-50 max-w-md bg-red-50 border-2 border-red-400 text-red-900 rounded-xl shadow-xl p-4 flex items-start gap-3 animate-in fade-in slide-in-from-bottom-4 print:hidden"
    >
      <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
      <div className="flex-1 text-xs space-y-1">
        <p className="font-bold text-red-800">
          Error al guardar en la base de datos
          {alertData.table ? ` (${alertData.table})` : ""}
        </p>
        <p className="text-red-700 leading-relaxed">{alertData.error}</p>
        {alertData.code && (
          <p className="text-[10px] font-mono text-red-500">Código: {alertData.code}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => setAlertData(null)}
        aria-label="Cerrar alerta de sincronización"
        className="p-1 rounded-md text-red-500 hover:text-red-800 hover:bg-red-100 transition-colors cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
