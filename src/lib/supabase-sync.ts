/**
 * Motor de Sincronización Automática Bidireccional entre Sistema Next.js y Supabase
 * ERP Planta Industrial INCEGUA S.R.L.
 */

export type SyncStatus = "idle" | "syncing" | "synced" | "error" | "offline";

export interface SyncState {
  status: SyncStatus;
  lastSyncTime: Date | null;
  pendingCount: number;
  lastError: string | null;
  counts: Record<string, number>;
}

export interface QueuedOperation {
  id: string;
  table: string;
  action: "insert" | "update" | "delete" | "upsert";
  data?: unknown;
  recordId?: string;
  match?: Record<string, unknown>;
  timestamp: number;
}

type SyncListener = (state: SyncState) => void;

class SupabaseSyncEngine {
  private status: SyncStatus = "idle";
  private lastSyncTime: Date | null = null;
  private lastError: string | null = null;
  private counts: Record<string, number> = {};
  private listeners: Set<SyncListener> = new Set();
  private isSyncing = false;
  private inFlightPushes = 0;
  private lastPushStartedAt = 0;
  private autoSyncIntervalId: ReturnType<typeof setInterval> | null = null;
  private isInitialized = false;

  constructor() {
    if (typeof window !== "undefined") {
      this.initListeners();
    }
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((fn) => {
      try {
        fn(state);
      } catch (e) {
        console.error("Error in sync listener:", e);
      }
    });

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("erp_sync_state_changed", { detail: state }));
    }
  }

  public getState(): SyncState {
    return {
      status: this.status,
      lastSyncTime: this.lastSyncTime,
      pendingCount: this.getQueue().length,
      lastError: this.lastError,
      counts: { ...this.counts }
    };
  }

  private getQueue(): QueuedOperation[] {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("erp_sync_queue");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  }

  private saveQueue(queue: QueuedOperation[]) {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem("erp_sync_queue", JSON.stringify(queue));
      this.notify();
    } catch (e) {
      console.error("Error saving sync queue:", e);
    }
  }

  public queueOperation(op: Omit<QueuedOperation, "id" | "timestamp">) {
    const queue = this.getQueue();
    const newOp: QueuedOperation = {
      ...op,
      id: `op-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now()
    };
    queue.push(newOp);
    this.saveQueue(queue);

    // Intentar vaciar la cola inmediatamente si estamos online
    if (typeof navigator === "undefined" || navigator.onLine) {
      this.flushQueue();
    }
  }

  public async flushQueue(): Promise<boolean> {
    const queue = this.getQueue();
    if (queue.length === 0) return true;

    const validQueue = queue.filter((q) => Boolean(q.table && q.action));
    if (validQueue.length === 0) {
      this.saveQueue([]);
      return true;
    }

    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          operations: validQueue.map((q) => ({
            table: q.table,
            action: q.action,
            data: q.data,
            id: q.recordId,
            match: q.match,
          })),
        }),
      });

      const json = await res.json().catch(() => null);
      if (res.ok && json?.success) {
        this.saveQueue([]);
        this.status = "synced";
        this.lastError = null;
        this.notify();
        return true;
      }

      // Si el servidor devolvió resultados por operación, descartar las exitosas y las que
      // fallaron permanentemente con 400 (UUID inválido, duplicado 23505, registro inexistente PGRST116, etc.)
      // para evitar un bucle infinito de reintentos que bloquea el sync.
      const results = Array.isArray(json?.results) ? json.results : null;
      if (results && results.length === validQueue.length) {
        const remaining: QueuedOperation[] = [];
        validQueue.forEach((op, idx) => {
          const r = results[idx] as { success?: boolean; httpStatus?: number; error?: string; code?: string } | undefined;
          if (r?.success) return;
          if (r?.httpStatus === 400 || res.status === 400) {
            console.warn(
              `[Sync] Descartando operación en cola (${op.table}/${op.action}) por error permanente 400:`,
              r?.error || r?.code
            );
            return;
          }
          remaining.push(op);
        });
        this.saveQueue(remaining);
        if (remaining.length === 0) {
          this.status = "synced";
          this.lastError = null;
          this.notify();
          return true;
        }
      } else if (res.status === 400) {
        console.warn("[Sync] Descartando cola pendiente por error permanente 400:", json?.error);
        this.saveQueue([]);
        this.status = "synced";
        this.lastError = null;
        this.notify();
        return true;
      }

      const msg = json?.error || `HTTP ${res.status}: Error al sincronizar cola pendiente`;
      this.status = "error";
      this.lastError = msg;
      this.notify();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("erp_sync_error", {
            detail: { table: "sync_queue", action: "flush", error: msg, code: json?.code },
          })
        );
      }
      return false;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error de red";
      console.warn("Could not flush sync queue, will retry later:", msg);
      return false;
    }
  }

  /**
   * Sincroniza desde Supabase hacia la aplicación (PULL).
   * Actualiza el store y almacena en caché local para persistencia.
   */
  public async pullFromSupabase(): Promise<boolean> {
    if (this.isSyncing || this.inFlightPushes > 0) return false;
    this.isSyncing = true;
    const pullStartedAt = Date.now();
    this.status = "syncing";
    this.notify();

    try {
      const response = await fetch("/api/sync", {
        method: "GET",
        headers: { "Cache-Control": "no-cache" }
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => null);
        const serverMsg = errJson?.error || `HTTP ${response.status}: ${response.statusText}`;
        this.lastError = serverMsg;
        this.status = "error";
        console.warn("Sync GET /api/sync warning:", serverMsg);
        return false;
      }

      const json = await response.json();
      if (!json.success || !json.data) {
        throw new Error(json.error || "Formato de respuesta inválido");
      }

      // Si ocurrió un PUSH mientras el GET estaba en vuelo, no sobrescribir los cambios locales recientes
      if (this.inFlightPushes > 0 || this.lastPushStartedAt > pullStartedAt) {
        return true;
      }

      const data = json.data;
      this.counts = json.counts || {};

      // Guardar en el store en memoria y localStorage
      if (typeof window !== "undefined") {
        // Importación dinámica para evitar ciclos
        const { store } = await import("./store");
        store.loadFromSupabaseData(data);

        // Guardar marca de tiempo
        this.lastSyncTime = new Date();
        this.lastError = null;
        this.status = "synced";
        localStorage.setItem("erp_last_sync_time", this.lastSyncTime.toISOString());

        // Procesar cualquier cambio pendiente en cola
        await this.flushQueue();

        // Despachar eventos de actualización a toda la interfaz
        window.dispatchEvent(new CustomEvent("erp_sync_completed", { detail: this.counts }));
        window.dispatchEvent(new CustomEvent("erp_brick_types_updated"));
        window.dispatchEvent(new CustomEvent("erp_employees_updated"));
        window.dispatchEvent(new CustomEvent("erp_customers_updated"));
        window.dispatchEvent(new CustomEvent("erp_batches_updated"));
        window.dispatchEvent(new CustomEvent("erp_inventory_updated"));
        window.dispatchEvent(new CustomEvent("erp_orders_updated"));
        window.dispatchEvent(new CustomEvent("erp_sales_updated"));
        window.dispatchEvent(new CustomEvent("erp_payroll_updated"));
        window.dispatchEvent(new CustomEvent("erp_cash_updated"));
        window.dispatchEvent(new CustomEvent("erp_attendance_updated"));
      }

      return true;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error al conectar con Supabase";
      console.warn("Error pulling from Supabase:", msg);
      this.lastError = msg;
      this.status = typeof navigator !== "undefined" && !navigator.onLine ? "offline" : "error";
      return false;
    } finally {
      this.isSyncing = false;
      this.notify();
    }
  }

  /**
   * Envía una mutación inmediatamente a Supabase (PUSH) devolviendo el detalle del error si falla.
   * Solo encola para reintento si es un error de red/conectividad o 5xx.
   */
  public async pushChangeDetailed(
    table: string,
    action: "insert" | "update" | "delete" | "upsert",
    data?: unknown,
    recordId?: string,
    match?: Record<string, unknown>
  ): Promise<{ success: boolean; error?: string; code?: string; record?: unknown }> {
    this.inFlightPushes++;
    this.lastPushStartedAt = Date.now();
    try {
      const res = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ table, action, data, id: recordId, match })
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        const msg = json?.error || `HTTP ${res.status}`;
        if (res.status >= 500) {
          this.queueOperation({ table, action, data, recordId, match });
        }
        this.status = "error";
        this.lastError = msg;
        this.notify();
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("erp_sync_error", {
              detail: { table, action, error: msg, code: json?.code },
            })
          );
        }
        return { success: false, error: msg, code: json?.code };
      }

      if (json?.success) {
        this.lastSyncTime = new Date();
        this.status = "synced";
        this.lastError = null;
        this.notify();
        return { success: true, record: json?.results?.[0]?.record };
      }

      const errMsg =
        json?.error ||
        json?.results?.find((r: { success: boolean; error?: string }) => !r.success)?.error ||
        "Operación no completada en Supabase";
      const errCode =
        json?.code ||
        json?.results?.find((r: { success: boolean; code?: string }) => !r.success)?.code;

      // No reencolar errores de integridad/permisos/FK/RLS
      this.status = "error";
      this.lastError = errMsg;
      this.notify();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("erp_sync_error", {
            detail: { table, action, error: errMsg, code: errCode },
          })
        );
      }
      return { success: false, error: errMsg, code: errCode };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error de red";
      console.warn(`[Sync] PUSH a ${table} falló, encolando para reintento:`, msg);
      this.queueOperation({ table, action, data, recordId, match });
      this.status = "error";
      this.lastError = `Pendiente de sincronizar (${table}): ${msg}`;
      this.notify();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("erp_sync_error", {
            detail: { table, action, error: this.lastError },
          })
        );
      }
      return { success: false, error: msg };
    } finally {
      this.inFlightPushes = Math.max(0, this.inFlightPushes - 1);
    }
  }

  public async pushChange(
    table: string,
    action: "insert" | "update" | "delete" | "upsert",
    data?: unknown,
    recordId?: string,
    match?: Record<string, unknown>
  ): Promise<boolean> {
    const res = await this.pushChangeDetailed(table, action, data, recordId, match);
    return res.success;
  }

  private initListeners() {
    if (this.isInitialized) return;
    this.isInitialized = true;

    // Cargar última sincronización guardada
    try {
      const savedTime = localStorage.getItem("erp_last_sync_time");
      if (savedTime) {
        this.lastSyncTime = new Date(savedTime);
      }
    } catch {}

    // Eventos de conexión
    window.addEventListener("online", () => {
      this.status = "syncing";
      this.notify();
      this.flushQueue().then(() => this.pullFromSupabase());
    });

    window.addEventListener("offline", () => {
      this.status = "offline";
      this.notify();
    });

    // Sincronizar automáticamente cuando el usuario regresa a la pestaña
    window.addEventListener("focus", () => {
      const now = Date.now();
      const last = this.lastSyncTime ? this.lastSyncTime.getTime() : 0;
      // Si pasaron más de 15 segundos desde la última sync, actualizar
      if (now - last > 15000) {
        this.pullFromSupabase();
      }
    });

    // Iniciar auto-sync cada 30 segundos en segundo plano
    this.startAutoSync(30);

    // Ejecución inicial inmediata después de que el módulo cargue
    queueMicrotask(() => {
      this.pullFromSupabase();
    });
  }

  public startAutoSync(intervalSeconds = 30) {
    if (this.autoSyncIntervalId) {
      clearInterval(this.autoSyncIntervalId);
    }
    this.autoSyncIntervalId = setInterval(() => {
      if (typeof navigator !== "undefined" && navigator.onLine) {
        this.pullFromSupabase();
      }
    }, intervalSeconds * 1000);
  }

  public stopAutoSync() {
    if (this.autoSyncIntervalId) {
      clearInterval(this.autoSyncIntervalId);
      this.autoSyncIntervalId = null;
    }
  }
}

// Singleton de sincronización global
export const supabaseSync = new SupabaseSyncEngine();
