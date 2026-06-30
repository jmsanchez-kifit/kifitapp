import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!;
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!;
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@kifit.app';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const { session_id } = await req.json();
    if (!session_id) {
      return new Response(JSON.stringify({ error: 'session_id requerido' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }
    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: promoted } = await admin.from('class_waitlist').select('user_id').eq('session_id', session_id).not('promoted_at', 'is', null).gte('promoted_at', new Date(Date.now() - 30_000).toISOString()).order('promoted_at', { ascending: false }).limit(1).single();
    if (!promoted) return new Response(JSON.stringify({ ok: true, push_sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const { data: session } = await admin.from('class_sessions').select('nombre, fecha, hora_inicio').eq('id', session_id).single();
    const fecha = session ? new Date(session.fecha + 'T' + session.hora_inicio).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    const hora = session?.hora_inicio?.slice(0, 5) ?? '';
    const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', promoted.user_id);
    if (!subs?.length) return new Response(JSON.stringify({ ok: true, push_sent: 0 }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const payload = JSON.stringify({ titulo: '¡Se liberó un cupo!', mensaje: `Tienes reserva confirmada en ${session?.nombre ?? 'la clase'} — ${fecha} a las ${hora}`, url: '/clases' });
    let pushSent = 0;
    const toDelete: string[] = [];
    await Promise.all(subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 7200 });
        pushSent++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) toDelete.push(s.id);
      }
    }));
    if (toDelete.length) await admin.from('push_subscriptions').delete().in('id', toDelete);
    return new Response(JSON.stringify({ ok: true, push_sent: pushSent }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (e: any) {
    return new Response(JSON.stringify({ error: e?.message || 'Error interno' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
