// Clave pública VAPID (segura para incluir en cliente)
export const VAPID_PUBLIC_KEY =
  'BOeVpXdrkjTHO4gVErx7OkLVc6B7iq1J9_zR7t6tvA53HVkhyYR2WyXq2FWWZnbFj7eRKt6HGQBVSUGW30wK1P0';

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}
