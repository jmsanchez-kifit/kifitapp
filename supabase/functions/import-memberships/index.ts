import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface PurchaseRow {
  rut: string;
  plan: string;
  renovacion: string;
  fecha: string;   // "25/06/2026 10:20"
  orden: string;   // "KIFIT025249"
  servicio: string;
  estado: string;  // "AUTHORIZED" | "OK"
}

function mapPlanTipo(plan: string): string {
  const p = plan.toLowerCase();
  if (p.includes("2 x") || p.includes("2x")) return "2x";
  if (p.includes("3 x") || p.includes("3x")) return "3x";
  if (p.includes("5 x") || p.includes("5x")) return "5x";
  return "otro";
}

function calcularFechas(fechaStr: string, renovacion: string): { plan_inicio: string; plan_fin: string } {
  const [datePart] = fechaStr.split(" ");
  const [day, month, year] = datePart.split("/");
  const inicio = new Date(`${year}-${month}-${day}`);
  const fin = new Date(inicio);

  if (renovacion.includes("1 semana")) fin.setDate(fin.getDate() + 7);
  else if (renovacion.includes("2 meses")) fin.setMonth(fin.getMonth() + 2);
  else if (renovacion.includes("3 meses")) fin.setMonth(fin.getMonth() + 3);
  else fin.setMonth(fin.getMonth() + 1); // default: 1 mes

  return {
    plan_inicio: inicio.toISOString().split("T")[0],
    plan_fin: fin.toISOString().split("T")[0],
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Verificar que es admin
  const authHeader = req.headers.get("authorization");
  if (!authHeader) return json({ error: "No autorizado" }, 401);

  const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { authorization: authHeader } },
  });
  const { data: { user } } = await userClient.auth.getUser();
  if (!user) return json({ error: "No autorizado" }, 401);

  const { data: roleData } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", user.id)
    .eq("role", "admin")
    .single();
  if (!roleData) return json({ error: "Solo admins pueden importar compras" }, 403);

  const body = await req.json().catch(() => null);
  if (!body?.rows || !Array.isArray(body.rows)) {
    return json({ error: "Se esperaba { rows: [...] }" }, 400);
  }

  const rows: PurchaseRow[] = body.rows;
  let sin_usuario = 0;

  // Filtrar filas válidas
  const validRows = rows.filter((row: PurchaseRow) => row.rut && row.orden && row.fecha);
  if (validRows.length === 0) {
    return json({ ok: true, insertados: 0, sin_usuario: 0 }, 200);
  }

  // 1. Buscar todos los profiles por RUT en una sola query
  const allRuts = [...new Set(validRows.map((r: PurchaseRow) => r.rut))];
  const { data: profiles } = await admin
    .from("profiles")
    .select("id, rut")
    .in("rut", allRuts);

  const rutToUserId = new Map<string, string>();
  for (const p of (profiles ?? [])) {
    if (p.rut) rutToUserId.set(p.rut, p.id);
  }

  // 2. Construir todos los records
  const records = validRows.map((row: PurchaseRow) => {
    const { plan_inicio, plan_fin } = calcularFechas(row.fecha, row.renovacion ?? "");
    const plan_tipo = mapPlanTipo(row.plan ?? "");
    const user_id = rutToUserId.get(row.rut) ?? null;
    if (!user_id) sin_usuario++;
    return {
      rut: row.rut,
      user_id,
      plan_tipo,
      plan_inicio,
      plan_fin,
      servicio: row.servicio ?? null,
      orden: row.orden,
      estado_pago: row.estado,
    };
  });

  // 3. Upsert masivo en una sola query
  const { error: upsertError } = await admin
    .from("memberships")
    .upsert(records, { onConflict: "orden" });

  if (upsertError) {
    console.error("bulk upsert error:", upsertError);
    return json({ error: "Error al importar membresías" }, 500);
  }

  return json({ ok: true, insertados: records.length, sin_usuario }, 200);
});

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
