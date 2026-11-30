"use server"

import { createClient } from "@supabase/supabase-js"
import { createServerClient } from "@/lib/supabase/server"
import crypto from "crypto"

function getEncryptionKey(): Buffer {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || "incegua-fallback-key";
  return crypto.createHash("sha256").update(secret).digest();
}

function encryptAccessPassword(plain: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptAccessPassword(payload: string): string | null {
  try {
    const [ivHex, tagHex, dataHex] = payload.split(":");
    if (!ivHex || !tagHex || !dataHex) return null;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return null;
  }
}

export async function createUserAction(formData: FormData) {
  // 1. Validate that the current user is an admin
  const supabaseServer = await createServerClient()
  const { data: { user } } = await supabaseServer.auth.getUser()

  if (!user) {
    return { error: "No autorizado" }
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  const adminClient = createClient(supabaseUrl, serviceKey)

  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  const normalizedRole = profile?.role?.toLowerCase()

  if (normalizedRole !== "admin" && normalizedRole !== "superadmin") {
    return { error: "No tienes permisos para crear usuarios" }
  }

  const email = formData.get("email") as string
  const password = formData.get("password") as string
  const full_name = formData.get("full_name") as string
  const position = formData.get("position") as string
  const whatsapp = ((formData.get("whatsapp") as string) || "").trim()
  const role = formData.get("role") as string
  const allowed_modules_raw = formData.get("allowed_modules") as string

  // El rol de SuperAdmin es exclusivo: Ni Admin ni nadie puede crear nuevos SuperAdmin
  if (role === "superadmin") {
    return { error: "Acceso denegado: El rol de Super Administrador es único y exclusivo. No se pueden crear nuevos usuarios con este rol." }
  }

  // Si quien solicita es Admin, no puede crear cuentas de Administrador
  if (normalizedRole === "admin" && role === "admin") {
    return { error: "Acceso denegado: Solo el Super Administrador puede crear cuentas con rol de Administrador." }
  }

  let allowed_modules: string[] = []
  try {
    if (allowed_modules_raw) {
      allowed_modules = JSON.parse(allowed_modules_raw)
    }
  } catch (e) {
    allowed_modules = []
  }
  allowed_modules = allowed_modules.filter((m) => m !== "/admin/usuarios");

  if (!email || !password || !full_name || !role) {
    return { error: "Faltan campos obligatorios" }
  }

  // 2. Create the user using the admin API to bypass rate limits and email confirmation
  const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      role,
      full_name,
      position,
      whatsapp,
      allowed_modules,
      access_key_enc: encryptAccessPassword(password),
    }
  })

  if (authError) {
    return { error: authError.message }
  }

  if (!authData.user) {
    return { error: "No se pudo crear el usuario" }
  }

  // 3. Create the profile.
  // We attempt with the selected role first; if the database enum doesn't contain it yet,
  // we fallback to the corresponding base permission role while preserving custom role in user_metadata.
  let profileError;
  const { error: initialErr } = await adminClient
    .from("profiles")
    .upsert({
      id: authData.user.id,
      full_name,
      position,
      role: role as any,
      email,
    })

  if (initialErr) {
    // If enum restriction error, map to base permission role
    const dbBaseRole = (role === 'cajero' || role === 'entrega_recepcion')
      ? 'ventas'
      : role === 'ing_produccion'
      ? 'produccion'
      : role;

    const { error: fallbackErr } = await adminClient
      .from("profiles")
      .upsert({
        id: authData.user.id,
        full_name,
        position,
        role: dbBaseRole as any,
        email,
      });

    profileError = fallbackErr;
  }

  if (profileError) {
    console.error("Error creating profile:", profileError)
    return { error: "Usuario creado en Auth, pero error al guardar perfil: " + profileError.message }
  }

  return { success: true }
}

export async function deleteUserAction(targetUserId: string) {
  const supabaseServer = await createServerClient()
  const { data: { user } } = await supabaseServer.auth.getUser()

  if (!user) return { error: "No autorizado" }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  const adminClient = createClient(supabaseUrl, serviceKey)

  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  const userMetadataRole = user.user_metadata?.role?.toLowerCase()
  const isMasterRequester = user.email?.toLowerCase() === "darinka.arias18@gmail.com" || userMetadataRole === "superadmin"
  const normalizedRole = isMasterRequester ? "superadmin" : (profile?.role?.toLowerCase() || userMetadataRole)

  // Solo admin y superadmin pueden eliminar usuarios
  if (normalizedRole !== "admin" && normalizedRole !== "superadmin") {
    return { error: "Solo los administradores pueden eliminar usuarios" }
  }

  // Obtener perfil del usuario objetivo
  const { data: targetProfile } = await adminClient
    .from("profiles")
    .select("id, email, full_name, role")
    .eq("id", targetUserId)
    .single()

  const isMasterTarget = 
    targetUserId === "83ea7d79-d6d7-4d73-b9ee-5304497df779" ||
    targetProfile?.email?.toLowerCase() === "darinka.arias18@gmail.com" ||
    targetProfile?.role === "superadmin"

  // BLINDAJE INMUTABLE: La cuenta principal de SuperAdmin jamás puede ser borrada ni anulada
  if (isMasterTarget) {
    return { error: "Acción estrictamente denegada: La cuenta de Super Administrador está blindada y jamás puede ser eliminada." }
  }

  // Un Administrador no puede eliminar a un Administrador
  if (normalizedRole === "admin" && targetProfile?.role === "admin") {
    return { error: "Acceso denegado: Un Administrador no tiene permisos para eliminar una cuenta de Administrador." }
  }

  const adminAuthClient = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false }
  })

  // Eliminar de Supabase Auth si existe
  const { error: deleteError } = await adminAuthClient.auth.admin.deleteUser(targetUserId)

  if (deleteError && !deleteError.message?.toLowerCase().includes("not found")) {
    return { error: "Error al eliminar en Supabase Auth: " + deleteError.message }
  }

  // Eliminar de la tabla profiles
  const { error: profileDeleteError } = await adminClient.from("profiles").delete().eq("id", targetUserId)
  if (profileDeleteError) {
    return { error: "Error al eliminar perfil: " + profileDeleteError.message }
  }

  return { success: true }
}

export async function updateUserAction(formData: FormData) {
  const supabaseServer = await createServerClient()
  const { data: { user } } = await supabaseServer.auth.getUser()

  if (!user) return { error: "No autorizado" }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || ""
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ""
  const adminClient = createClient(supabaseUrl, serviceKey)

  const { data: profile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single()

  const userMetadataRole = user.user_metadata?.role?.toLowerCase()
  const isMasterRequester = user.email?.toLowerCase() === "darinka.arias18@gmail.com" || userMetadataRole === "superadmin"
  const normalizedRole = isMasterRequester ? "superadmin" : (profile?.role?.toLowerCase() || userMetadataRole)

  // Solo admin y superadmin pueden editar
  if (normalizedRole !== "admin" && normalizedRole !== "superadmin") {
    return { error: "Solo los administradores pueden editar usuarios" }
  }

  const targetUserId = formData.get("id") as string
  const full_name = formData.get("full_name") as string
  const position = formData.get("position") as string
  const whatsapp = ((formData.get("whatsapp") as string) || "").trim()
  const role = formData.get("role") as string
  const email = (formData.get("email") as string)?.trim()
  const password = (formData.get("password") as string)?.trim() // opcional
  const allowed_modules_raw = formData.get("allowed_modules") as string

  // Obtener perfil del usuario objetivo
  const { data: targetProfile } = await adminClient
    .from("profiles")
    .select("id, email, role")
    .eq("id", targetUserId)
    .single()

  const isTargetMaster = 
    targetUserId === "83ea7d79-d6d7-4d73-b9ee-5304497df779" ||
    targetProfile?.email?.toLowerCase() === "darinka.arias18@gmail.com" ||
    targetProfile?.role === "superadmin"

  // BLINDAJE INMUTABLE: La cuenta de SuperAdmin jamás puede ser editada ni degradada
  if (isTargetMaster) {
    return { error: "Acción estrictamente denegada: La cuenta de Super Administrador está blindada y no permite edición." }
  }

  // Un Administrador no puede editar a un Administrador
  if (normalizedRole === "admin" && targetProfile?.role === "admin") {
    return { error: "Acceso denegado: Un Administrador no tiene permisos para editar la cuenta de un Administrador." }
  }

  // Nadie puede asignar o promover al rol de SuperAdmin
  if (role === "superadmin" && targetProfile?.role !== "superadmin") {
    return { error: "Acceso denegado: El rol de Super Administrador es único y exclusivo. No se puede asignar a otros usuarios." }
  }

  let allowed_modules: string[] = []
  try {
    if (allowed_modules_raw) {
      allowed_modules = JSON.parse(allowed_modules_raw)
    }
  } catch (e) {
    allowed_modules = []
  }
  allowed_modules = allowed_modules.filter((m) => m !== "/admin/usuarios");

  if (!targetUserId || !full_name || !role) {
    return { error: "Faltan campos obligatorios" }
  }

  const { data: existingAuthUser } = await adminClient.auth.admin.getUserById(targetUserId);
  const existingAccessEnc = existingAuthUser?.user?.user_metadata?.access_key_enc;

  // Actualizar en Auth (user_metadata, email y password)
  const authUpdatePayload: any = {
    user_metadata: {
      role,
      full_name,
      position,
      whatsapp,
      allowed_modules,
      ...(password && password !== ""
        ? { access_key_enc: encryptAccessPassword(password) }
        : existingAccessEnc
        ? { access_key_enc: existingAccessEnc }
        : {}),
    }
  };

  if (email && email !== "") {
    authUpdatePayload.email = email;
    authUpdatePayload.email_confirm = true; // Auto-confirmar cambio de correo realizado por superadmin
  }

  if (password && password !== "") {
    if (password.length < 6) {
      return { error: "La nueva contraseña debe tener un mínimo de 6 caracteres." }
    }
    authUpdatePayload.password = password;
  }

  const { error: updateAuthError } = await adminClient.auth.admin.updateUserById(
    targetUserId,
    authUpdatePayload
  );

  if (updateAuthError) {
    return { error: "Error al actualizar en Auth: " + updateAuthError.message };
  }

  // Actualizar perfil público
  const profileUpdates: any = { full_name, position, role: role as any };
  if (email && email !== "") {
    profileUpdates.email = email;
  }

  let { error: profileError } = await adminClient
    .from("profiles")
    .update(profileUpdates)
    .eq("id", targetUserId);

  if (profileError) {
    const dbBaseRole = (role === 'cajero' || role === 'entrega_recepcion')
      ? 'ventas'
      : role === 'ing_produccion'
      ? 'produccion'
      : role;

    profileUpdates.role = dbBaseRole as any;
    const { error: fallbackErr } = await adminClient
      .from("profiles")
      .update(profileUpdates)
      .eq("id", targetUserId);

    profileError = fallbackErr;
  }

  if (profileError) {
    return { error: "Error al actualizar perfil: " + profileError.message };
  }

  return { success: true }
}

export async function getWhatsAppAccessAction(targetUserId: string) {
  const supabaseServer = await createServerClient();
  const { data: { user } } = await supabaseServer.auth.getUser();
  if (!user) return { error: "No autorizado" };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const adminClient = createClient(supabaseUrl, serviceKey);

  const isMasterRequester =
    user.email?.toLowerCase() === "darinka.arias18@gmail.com" ||
    user.user_metadata?.role?.toLowerCase() === "superadmin";

  const { data: requesterProfile } = await adminClient
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  const normalizedRole = isMasterRequester
    ? "superadmin"
    : (requesterProfile?.role?.toLowerCase() || user.user_metadata?.role?.toLowerCase() || "");

  if (normalizedRole !== "superadmin" && normalizedRole !== "admin") {
    return { error: "Solo administradores pueden consultar accesos." };
  }

  const { data: targetData, error: targetErr } = await adminClient.auth.admin.getUserById(targetUserId);
  if (targetErr || !targetData?.user) {
    return { error: "No se pudo obtener la información del usuario." };
  }

  const meta = targetData.user.user_metadata || {};
  const enc = meta.access_key_enc as string | undefined;
  const plainPassword = enc ? decryptAccessPassword(enc) : null;

  return {
    success: true,
    hasPassword: Boolean(plainPassword),
    password: plainPassword || "",
    whatsapp: (meta.whatsapp as string) || "",
  };
}
