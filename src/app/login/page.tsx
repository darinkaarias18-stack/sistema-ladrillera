"use client"

import { useState, useRef, useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { AuditLogger } from "@/lib/audit-logger"
import {
  Mail,
  Lock,
  ArrowRight,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  Clock,
  Flame
} from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const supabase = createClient()
  
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isInactivityLogout, setIsInactivityLogout] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      if (typeof window !== "undefined") {
        const params = new URLSearchParams(window.location.search);
        if (params.get("reason") === "inactivity") {
          setIsInactivityLogout(true);
        }
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [])

  const emailInputRef = useRef<HTMLInputElement>(null)
  const passwordInputRef = useRef<HTMLInputElement>(null)

  const togglePasswordVisibility = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault()
    // Si el navegador autocompletó el campo pero el estado de React aún no lo capturó, sincronizarlo
    if (passwordInputRef.current) {
      const domValue = passwordInputRef.current.value
      if (domValue && !password) {
        setPassword(domValue)
      }
    }
    setShowPassword((prev) => !prev)
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    // Asegurar que si el navegador autocompletó los campos, se tomen los valores actuales del DOM
    const finalEmail = (email || emailInputRef.current?.value || "").trim()
    const finalPassword = password || passwordInputRef.current?.value || ""

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: finalEmail,
        password: finalPassword,
      })

      if (error) {
        throw error
      }

      // Registro de inicio de sesión exitoso en la auditoría inmutable
      if (data?.user) {
        const isMaster = finalEmail.toLowerCase() === "darinka.arias18@gmail.com";
        const resolvedRole = isMaster
          ? "superadmin"
          : (data.user.user_metadata?.role || "cajero");

        if (typeof window !== "undefined") {
          localStorage.setItem(
            "erp_current_user",
            JSON.stringify({
              id: data.user.id,
              name: data.user.user_metadata?.full_name || finalEmail,
              email: finalEmail,
              role: resolvedRole,
            })
          );
        }

        await AuditLogger.logAsync({
          user_id: data.user.id,
          user_name: data.user.user_metadata?.full_name || finalEmail,
          user_email: finalEmail,
          user_role: resolvedRole,
          action: "LOGIN_SUCCESS",
          severity: "low",
          module: "seguridad",
          description: `Inicio de sesión autenticado correctamente para ${finalEmail}`,
        })
      }

      // Refresh router to apply middleware and redirect
      router.push("/")
      router.refresh()
    } catch (err: unknown) {
      const errMessage = err instanceof Error ? err.message : "Credenciales incorrectas. Verifica tu correo y contraseña.";
      // Registro de alerta de seguridad ante fallos de login
      AuditLogger.logSecurityAlert(
        "medium",
        `Intento fallido de inicio de sesión para ${email || "correo no provisto"}`,
        { email, error: errMessage }
      )
      setError(errMessage)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#f8fafc]">
      {/* Panel Izquierdo: Identidad y Módulos del ERP Ladrillera */}
      <div className="hidden lg:flex lg:w-[58%] relative flex-col p-12 xl:p-16 text-white overflow-hidden bg-slate-950">
        {/* Fondo fotográfico */}
        <img
          src="/images/fondo-ladrillera.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none"
        />
        {/* Capa de vidrio oscuro con degradado vertical */}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/60 to-slate-950/75 backdrop-blur-[2px] pointer-events-none" />

        <div className="relative z-10 flex-1 flex flex-col justify-center max-w-xl">
          {/* Insignia de marca */}
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-600 shadow-lg shadow-orange-500/30 flex items-center justify-center mb-6">
            <Flame className="w-7 h-7 text-white" />
          </div>

          <p className="text-orange-400 text-xs font-semibold tracking-widest uppercase mb-2">
            SISTEMA ERP INDUSTRIAL
          </p>

          <h1 className="text-4xl lg:text-5xl font-bold text-white tracking-tight drop-shadow-md">
            Ladrillera INCEGUA S.R.L.
          </h1>

          <div className="h-1 w-16 bg-orange-500 rounded-full mt-5" />
        </div>

        {/* Pie del panel izquierdo */}
        <div className="relative z-10 mt-auto border-t border-white/10 pt-4 flex items-center justify-between text-xs text-slate-400">
          <span>© 2026 INCEGUA S.R.L.</span>
          <span>Sistema desarrollado por Darinka I. Arias T.</span>
        </div>
      </div>

      {/* Panel Derecho: Formulario de Inicio de Sesión */}
      <div className="flex-1 flex flex-col justify-center items-center px-6 py-12 sm:px-12 bg-[#f8fafc]">
        <div className="w-full max-w-[400px]">
          {/* Cabecera compacta solo visible en móvil */}
          <div className="flex items-center gap-3 mb-8 lg:hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 flex items-center justify-center shadow-md shadow-orange-500/20">
              <Flame className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 leading-tight">
                INCEGUA S.R.L.
              </p>
              <p className="text-xs text-slate-500">Sistema ERP Ladrillera</p>
            </div>
          </div>

          <div>
            <h2 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
              Iniciar Sesión
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Ingresa tus credenciales para acceder al sistema.
            </p>
          </div>

          <form className="mt-8 space-y-5" onSubmit={handleLogin}>
            {isInactivityLogout && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-3 animate-in fade-in duration-200">
                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-800 leading-relaxed">
                  Tu sesión se cerró automáticamente tras <strong>15 minutos de inactividad</strong> para proteger la información del sistema. Por favor, vuelve a ingresar tus credenciales.
                </p>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <p className="text-sm text-red-600">{error}</p>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Correo Electrónico
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Mail className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    ref={emailInputRef}
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="block w-full pl-10 pr-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors text-sm shadow-xs"
                    placeholder="correo@incegua.com"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="password" className="block text-xs font-semibold text-slate-700">
                    Contraseña
                  </label>
                  <span className="text-[11px] text-slate-400">
                    ¿Problemas? Contacta al Administrador
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <Lock className="h-4 w-4 text-slate-400" />
                  </div>
                  <input
                    ref={passwordInputRef}
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 transition-colors text-sm shadow-xs"
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    tabIndex={-1}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={togglePasswordVisibility}
                    title={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                    className="absolute inset-y-0 right-0 w-10 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors focus:outline-none cursor-pointer z-10"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="pt-1">
              <button
                type="submit"
                disabled={loading}
                className="group relative w-full flex items-center justify-center py-3 px-4 border border-transparent text-sm font-semibold rounded-xl text-white bg-gradient-to-r from-orange-600 via-orange-500 to-amber-500 hover:from-orange-500 hover:to-amber-400 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-orange-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-orange-500/25 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    Entrar al Sistema
                    <ArrowRight className="ml-2 h-4 w-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Pie de Seguridad Zero Trust */}
          <div className="mt-8 pt-6 border-t border-slate-200/80 text-center">
            <div className="inline-flex items-center justify-center gap-1.5 text-xs text-slate-500 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Autenticación Cifrada • Enfoque Zero Trust</span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1">
              INCEGUA S.R.L. — Acceso Restringido y Auditado
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
