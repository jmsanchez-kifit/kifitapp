import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!;
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!;
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@kifit.app';

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user }, error: userErr } = await userClient.auth.getUser();
    if (userErr || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Solo coaches y admins pueden disparar notificaciones
    const { data: roleData } = await admin
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
      .in('role', ['coach', 'admin'])
      .maybeSingle();
    if (!roleData) {
      return new Response(JSON.stringify({ error: 'Solo coaches y admins pueden notificar' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { session_id, promoted_user_id } = await req.json();
    if (!session_id || !promoted_user_id) {
      return new Response(JSON.stringify({ error: 'session_id y promoted_user_id son requeridos' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Validate: promoted user actually has an active booking for this session created recently
    const { data: booking } = await admin
      .from('class_bookings')
      .select('id')
      .eq('session_id', session_id)
      .eq('user_id', promoted_user_id)
      .eq('estado', 'reservada')
      .gte('created_at', new Date(Date.now() - 10 * 60 * 1000).toISOString())
      .maybeSingle();

    if (!booking) {
      return new Response(JSON.stringify({ error: 'Promoción no verificada' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Get session details for the notification message
    const { data: session } = await admin
      .from('class_sessions')
      .select('nombre, fecha, hora_inicio')
      .eq('id', session_id)
      .single();

    if (!session) {
      return new Response(JSON.stringify({ error: 'Clase no encontrada' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const [y, m, d] = (session.fecha as string).split('-').map(Number);
    const hora = (session.hora_inicio as string).slice(0, 5);
    const fechaStr = `${d}/${m}`;
    const titulo = '¡Se liberó un cupo!';
    const mensaje = `Tienes un lugar confirmado en ${session.nombre} el ${fechaStr} a las ${hora}`;

    // Create in-app notification record
    const { data: notif } = await admin
      .from('notifications')
      .insert({
        titulo,
        mensaje,
        url: '/clases',
        audience_type: 'user',
        audience_ids: [promoted_user_id],
        sent_by: user.id,
        total_recipients: 1,
      })
      .select()
      .single();

    if (notif) {
      await admin.from('notification_recipients').insert({
        notification_id: notif.id,
        user_id: promoted_user_id,
      });
    }

    // Send push notification to promoted user's subscribed devices
    const { data: subs } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .eq('user_id', promoted_user_id);

    let pushSent = 0;
    const toDelete: string[] = [];

    await Promise.all(
      (subs ?? []).map(async (s: any) => {
        try {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ titulo, mensaje, url: '/clases', notificationId: notif?.id }),
            { TTL: 60 * 60 * 24 }
          );
          pushSent++;
        } catch (e: any) {
          if (e?.statusCode === 404 || e?.statusCode === 410) toDelete.push(s.id);
        }
      })
    );

    if (toDelete.length) {
      await admin.from('push_subscriptions').delete().in('id', toDelete);
    }

    if (notif) {
      await admin.from('notifications').update({ push_sent: pushSent }).eq('id', notif.id);
    }

    return new Response(
      JSON.stringify({ ok: true, push_sent: pushSent }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e: any) {
    console.error('notify-waitlist error', e);
    return new Response(JSON.stringify({ error: e?.message || 'Error interno' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
