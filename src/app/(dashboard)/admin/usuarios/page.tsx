import { createServerClient } from "@/lib/supabase/server"
import { createClient } from "@supabase/supabase-js"
import { redirect } from "next/navigation"
import { UsersClient } from "./UsersClient"

import { Header } from "@/components/layout/header"

import { store } from "@/lib/store"

export default async function UsuariosPage() {
  const supabase = await createServerClient()
  
  // 1. Verify access
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) {
    redirect("/login")
  }

  // Usar el admin client para saltarse el RLS por si la política de lectura está bloqueando
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  const adminClient = createClient(supabaseUrl, serviceKey)

  // Usually you check role in middleware or layout, but we do it here too
  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()
  const isMaster = user.email?.toLowerCase() === "darinka.arias18@gmail.com"
  const normalizedRole = isMaster
    ? "superadmin"
    : (user.user_metadata?.role || profile?.role || "").toLowerCase()
    
  if (normalizedRole !== "admin" && normalizedRole !== "superadmin") {
    // Si no es admin ni superadmin, redirigir inmediatamente al dashboard principal
    redirect("/")
  }

  // 2. Fetch profiles and auth users using admin client (con fallback al cliente autenticado si la service key falla)
  const [{ data: adminProfiles, error: adminProfilesError }, { data: authUsers, error: authUsersError }] = await Promise.all([
    adminClient
      .from("profiles")
      .select("id, full_name, position, role, email, created_at")
      .order("created_at", { ascending: false }),
    adminClient.auth.admin.listUsers()
  ]);

  let profiles = adminProfiles;

  if (adminProfilesError) {
    console.warn(
      "Admin profiles fetch failed, falling back to authenticated client:",
      adminProfilesError.message || adminProfilesError.code || "Error desconocido"
    );
    const { data: sessionProfiles, error: sessionProfilesError } = await supabase
      .from("profiles")
      .select("id, full_name, position, role, email, created_at")
      .order("created_at", { ascending: false });

    if (sessionProfilesError) {
      console.error(
        "Error fetching profiles (session fallback):",
        sessionProfilesError.message || sessionProfilesError.code || "Error desconocido"
      );
    } else {
      profiles = sessionProfiles;
    }
  }

  if (authUsersError) {
    console.warn(
      "Admin listUsers failed:",
      authUsersError.message || "Error desconocido"
    );
  }

  const authUserMap = new Map((authUsers?.users || []).map(u => [u.id, u]));
  const profileIds = new Set((profiles || []).map(p => p.id));

  const mergedFromProfiles = (profiles || []).map(p => {
    const authUser = authUserMap.get(p.id);
    const metaRole = authUser?.user_metadata?.role;
    const metaAllowedModules = authUser?.user_metadata?.allowed_modules;
    return {
      ...p,
      role: (metaRole || p.role) as any,
      full_name: authUser?.user_metadata?.full_name || p.full_name,
      position: authUser?.user_metadata?.position || p.position,
      email: authUser?.email || p.email,
      whatsapp: authUser?.user_metadata?.whatsapp || "",
      allowed_modules: metaAllowedModules || [],
    };
  });

  // Incluir también usuarios existentes en auth.users que aún no tengan fila en profiles
  const missingFromProfiles = (authUsers?.users || [])
    .filter(u => !profileIds.has(u.id))
    .map(u => ({
      id: u.id,
      full_name: u.user_metadata?.full_name || u.email || "Usuario",
      position: u.user_metadata?.position || "",
      role: (u.user_metadata?.role || "cajero") as any,
      email: u.email || "",
      whatsapp: u.user_metadata?.whatsapp || "",
      created_at: u.created_at,
      allowed_modules: u.user_metadata?.allowed_modules || [],
    }));

  const mergedProfiles = [...mergedFromProfiles, ...missingFromProfiles];

  // Si quien accede es Admin (no SuperAdmin), ocultar la cuenta principal de SuperAdmin ("mi usuario")
  const roleFilteredProfiles = normalizedRole === "superadmin"
    ? mergedProfiles
    : mergedProfiles.filter(p => 
        p.role !== "superadmin" &&
        p.email?.toLowerCase() !== "darinka.arias18@gmail.com" &&
        p.id !== "83ea7d79-d6d7-4d73-b9ee-5304497df779"
      );

  const employees = store.getEmployees().filter(e => e.active);

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-slate-50">
      <Header title="Gestión de Usuarios" />
      <div className="flex-1 overflow-auto p-4 sm:p-6 lg:p-8">
        <div className="max-w-7xl mx-auto space-y-6 animate-in fade-in zoom-in-95 duration-200">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Gestión de Usuarios</h1>
          <p className="text-slate-500 mt-1">Administra los accesos y roles del personal en el sistema.</p>
        </div>
      </div>
      
      <UsersClient initialProfiles={roleFilteredProfiles} currentUserRole={normalizedRole || ""} employees={employees} />
        </div>
      </div>
    </div>
  )
}
