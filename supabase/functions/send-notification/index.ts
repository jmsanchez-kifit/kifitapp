import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import webpush from 'npm:web-push@3.6.7';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const VAPID_PUBLIC_KEY = Deno.env.get('VAPID_PUBLIC_KEY')!;
const VAPID_PRIVATE_KEY = Deno.env.get('VAPID_PRIVATE_KEY')!;
const VAPID_SUBJECT = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@kifit.app';

webpush.setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

interface Payload {
  titulo: string;
  mensaje: string;
  url?: string;
  audience_type: 'all' | 'group' | 'user';
  audience_ids: string[];
}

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
    const userId = user.id;

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: isAdmin } = await admin.rpc('has_role', { _user_id: userId, _role: 'admin' });
    if (!isAdmin) {
      return new Response(JSON.stringify({ error: 'Solo admin' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = (await req.json()) as Payload;
    const { titulo, mensaje, url, audience_type, audience_ids } = body;
    if (!titulo?.trim() || !mensaje?.trim()) {
      return new Response(JSON.stringify({ error: 'titulo y mensaje son obligatorios' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }
    if (!['all', 'group', 'user'].includes(audience_type)) {
      return new Response(JSON.stringify({ error: 'audience_type inválido' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Resolver destinatarios (sólo alumnos)
    let recipientIds: string[] = [];
    if (audience_type === 'all') {
      const { data, error } = await admin
        .from('user_roles')
        .select('user_id')
        .eq('role', 'alumno');
      if (error) throw error;
      recipientIds = (data ?? []).map((r) => r.user_id);
    } else if (audience_type === 'group') {
      if (!audience_ids?.length) {
        return new Response(JSON.stringify({ error: 'Selecciona al menos un grupo' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      const { data, error } = await admin
        .from('group_members')
        .select('user_id')
        .in('group_id', audience_ids);
      if (error) throw error;
      recipientIds = Array.from(new Set((data ?? []).map((r) => r.user_id)));
    } else if (audience_type === 'user') {
      if (!audience_ids?.length) {
        return new Response(JSON.stringify({ error: 'Selecciona al menos un alumno' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }
      recipientIds = Array.from(new Set(audience_ids));
    }

    if (recipientIds.length === 0) {
      return new Response(JSON.stringify({ error: 'Sin destinatarios' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Crear notificación
    const { data: notif, error: notifErr } = await admin
      .from('notifications')
      .insert({
        titulo: titulo.trim(),
        mensaje: mensaje.trim(),
        url: url?.trim() || null,
        audience_type,
        audience_ids: audience_type === 'all' ? [] : audience_ids,
        sent_by: userId,
        total_recipients: recipientIds.length,
      })
      .select()
      .single();
    if (notifErr) throw notifErr;

    // Insertar destinatarios
    const recipientRows = recipientIds.map((uid) => ({
      notification_id: notif.id,
      user_id: uid,
    }));
    const { error: recErr } = await admin.from('notification_recipients').insert(recipientRows);
    if (recErr) throw recErr;

    // Obtener suscripciones push de los destinatarios
    const { data: subs, error: subErr } = await admin
      .from('push_subscriptions')
      .select('id, endpoint, p256dh, auth')
      .in('user_id', recipientIds);
    if (subErr) throw subErr;

    const payload = JSON.stringify({
      titulo: notif.titulo,
      mensaje: notif.mensaje,
      url: notif.url || '/dashboard',
      notificationId: notif.id,
    });

    let pushSent = 0;
    const toDelete: string[] = [];
    await Promise.all(
      (subs ?? []).map(async (s) => {
        try {
          await webpush.sendNotification(
            {
              endpoint: s.endpoint,
              keys: { p256dh: s.p256dh, auth: s.auth },
            },
            payload,
            { TTL: 60 * 60 * 24 }
          );
          pushSent++;
        } catch (e: any) {
          const status = e?.statusCode;
          if (status === 404 || status === 410) toDelete.push(s.id);
          console.error('push error', status, e?.body);
        }
      })
    );

    if (toDelete.length) {
      await admin.from('push_subscriptions').delete().in('id', toDelete);
    }

    await admin.from('notifications').update({ push_sent: pushSent }).eq('id', notif.id);

    return new Response(
      JSON.stringify({
        ok: true,
        notification_id: notif.id,
        total_recipients: recipientIds.length,
        push_sent: pushSent,
        subscriptions_found: subs?.length ?? 0,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (e: any) {
    console.error('send-notification error', e);
    return new Response(JSON.stringify({ error: e?.message || 'Error interno' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
