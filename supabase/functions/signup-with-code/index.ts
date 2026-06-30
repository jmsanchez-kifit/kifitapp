import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

function validateRut(rut: string): boolean {
  const cleaned = rut.replace(/[^0-9K]/g, "").toUpperCase();
  if (!/^\d{7,8}[0-9K]$/.test(cleaned)) return false;
  const body = cleaned.slice(0, -1);
  const dv = cleaned.slice(-1);
  let sum = 0, mult = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const rem = 11 - (sum % 11);
  const expected = rem === 11 ? "0" : rem === 10 ? "K" : String(rem);
  return dv === expected;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const MAX_ATTEMPTS = 5;

function getClientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown"
  );
}

async function checkRateLimit(
  admin: ReturnType<typeof createClient>,
  ip: string,
): Promise<{ allowed: boolean; retryAfterSecs: number }> {
  const now = new Date();
  const resetAt = new Date(Date.now() + WINDOW_MS).toISOString();

  const { data: existing } = await admin
    .from("signup_rate_limits")
    .select("attempts, reset_at")
    .eq("ip", ip)
    .single();

  if (!existing || new Date(existing.reset_at) < now) {
    await admin
      .from("signup_rate_limits")
      .upsert({ ip, attempts: 1, reset_at: resetAt });
    return { allowed: true, retryAfterSecs: 0 };
  }

  if (existing.attempts >= MAX_ATTEMPTS) {
    const retryAfterSecs = Math.ceil(
      (new Date(existing.reset_at).getTime() - now.getTime()) / 1000,
    );
    return { allowed: false, retryAfterSecs };
  }

  await admin
    .from("signup_rate_limits")
    .update({ attempts: existing.attempts + 1 })
    .eq("ip", ip);
  return { allowed: true, retryAfterSecs: 0 };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const ip = getClientIp(req);
  const { allowed, retryAfterSecs } = await checkRateLimit(admin, ip);

  if (!allowed) {
    return json(
      { error: `Demasiados intentos. Intenta de nuevo en ${Math.ceil(retryAfterSecs / 60)} minutos.` },
      429,
      { "Retry-After": String(retryAfterSecs) },
    );
  }

  try {
    const body = await req.json().catch(() => null);
    if (!body) {
      return json({ error: "Cuerpo inválido" }, 400);
    }

    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    const nombre = String(body.nombre ?? "").trim();
    const code = String(body.code ?? "").trim().toUpperCase();
    const rut = String(body.rut ?? "").trim().toUpperCase();

    if (!email || !email.includes("@") || email.length > 255) {
      return json({ error: "Email inválido" }, 400);
    }
    if (password.length < 6 || password.length > 200) {
      return json({ error: "Contraseña inválida" }, 400);
    }
    if (!nombre || nombre.length > 100) {
      return json({ error: "Nombre inválido" }, 400);
    }
    if (!/^[A-Z]{6}$/.test(code)) {
      return json({ error: "Código KIFIT inválido" }, 400);
    }
    if (rut && !validateRut(rut)) {
      return json({ error: "RUT inválido" }, 400);
    }

    // Validar código maestro
    const { data: valid, error: vErr } = await admin.rpc(
      "validate_master_code",
      { _code: code },
    );
    if (vErr) {
      console.error("validate_master_code error:", vErr);
      return json({ error: "Error validando código" }, 500);
    }
    if (!valid) {
      return json({ error: "Código KIFIT inválido. Pídeselo a tu coach." }, 403);
    }

    // Crear usuario auto-confirmado (verificación de email deshabilitada)
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { nombre, rut: rut || null },
    });

    if (cErr) {
      const msg = cErr.message || "";
      if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("registered")) {
        return json({ error: "Este email ya está registrado" }, 409);
      }
      console.error("createUser error:", cErr);
      return json({ error: msg || "No se pudo crear la cuenta" }, 500);
    }

    const userId = created.user?.id;

    if (userId) {
      // Asignar rol alumno — crítico: si falla, el usuario no puede entrar a la app
      const { error: roleErr } = await admin
        .from("user_roles")
        .insert({ user_id: userId, role: "alumno" });
      if (roleErr) {
        console.error("role insert error:", roleErr);
        // Eliminar el usuario creado para no dejar un estado inconsistente
        await admin.auth.admin.deleteUser(userId);
        return json({ error: "Error configurando la cuenta. Intenta de nuevo." }, 500);
      }

      // Marcar código validado en perfil — no crítico si falla
      const { error: profileErr } = await admin
        .from("profiles")
        .update({ master_code_validated: true })
        .eq("id", userId);
      if (profileErr) {
        console.error("profiles update error (non-critical):", profileErr);
      }

      // Inscribir en grupos — no crítico si falla
      const { error: groupErr } = await admin.rpc("enroll_user_in_all_groups", { _user_id: userId });
      if (groupErr) {
        console.error("enroll_user_in_all_groups error (non-critical):", groupErr);
      }
    }

    return json({ ok: true, user_id: userId, requires_verification: false }, 200);
  } catch (e) {
    console.error("signup-with-code unexpected:", e);
    return json({ error: "Error inesperado" }, 500);
  }
});

function json(body: unknown, status: number, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", ...extraHeaders },
  });
}
