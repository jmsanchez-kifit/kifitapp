import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { VAPID_PUBLIC_KEY, pushSupported, urlBase64ToUint8Array } from '@/lib/pushConfig';

const SW_PATH = '/sw-push.js';

export type PushStatus = 'unsupported' | 'denied' | 'granted' | 'default' | 'loading';

export function usePushNotifications() {
  const [status, setStatus] = useState<PushStatus>('loading');
  const [subscribing, setSubscribing] = useState(false);

  const refresh = useCallback(async () => {
    if (!pushSupported()) {
      setStatus('unsupported');
      return;
    }
    const perm = Notification.permission;
    if (perm === 'denied') {
      setStatus('denied');
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration(SW_PATH);
      const sub = await reg?.pushManager.getSubscription();
      if (sub && perm === 'granted') setStatus('granted');
      else setStatus(perm);
    } catch {
      setStatus(perm);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const subscribe = useCallback(async () => {
    if (!pushSupported()) return false;
    setSubscribing(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') {
        setStatus(perm);
        return false;
      }
      const reg =
        (await navigator.serviceWorker.getRegistration(SW_PATH)) ||
        (await navigator.serviceWorker.register(SW_PATH, { scope: '/' }));
      await navigator.serviceWorker.ready;

      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY).buffer as ArrayBuffer,
        });
      }

      const json = sub.toJSON() as { endpoint: string; keys?: { p256dh?: string; auth?: string } };
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId || !json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        return false;
      }
      await supabase.from('push_subscriptions').upsert(
        {
          user_id: userId,
          endpoint: json.endpoint,
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
          user_agent: navigator.userAgent,
        },
        { onConflict: 'endpoint' }
      );
      setStatus('granted');
      return true;
    } catch (e) {
      console.error('subscribe error', e);
      return false;
    } finally {
      setSubscribing(false);
    }
  }, []);

  const unsubscribe = useCallback(async () => {
    try {
      const reg = await navigator.serviceWorker.getRegistration(SW_PATH);
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
        await sub.unsubscribe();
      }
      setStatus(Notification.permission);
    } catch (e) {
      console.error('unsubscribe error', e);
    }
  }, []);

  return { status, subscribing, subscribe, unsubscribe, refresh };
}
