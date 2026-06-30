import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const DB_NAME = 'kifit-offline';
const STORE_NAME = 'exercise_logs_queue';
const DB_VERSION = 1;

interface QueuedLog {
  id: string; // timestamp + random
  user_id: string;
  exercise_id: string;
  fecha: string;
  serie_numero: number;
  peso_real: number | null;
  reps_reales: number | null;
  band_color: string | null;
  queuedAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllQueued(): Promise<QueuedLog[]> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => resolve(req.result as QueuedLog[]);
    req.onerror = () => reject(req.error);
  });
}

async function addToQueue(log: QueuedLog): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(log);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function removeFromQueue(id: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Evento para mantener sincronizadas todas las instancias del hook (banner + pantalla de entrenar)
const QUEUE_EVENT = 'kifit-queue-updated';
// Candado a nivel de módulo: evita que dos instancias sincronicen a la vez
let syncInProgress = false;

export function useOfflineQueue() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshCount = useCallback(async () => {
    const items = await getAllQueued().catch(() => []);
    setPendingCount(items.length);
  }, []);

  useEffect(() => {
    refreshCount();
    const onQueueUpdate = () => refreshCount();
    window.addEventListener(QUEUE_EVENT, onQueueUpdate);
    return () => window.removeEventListener(QUEUE_EVENT, onQueueUpdate);
  }, [refreshCount]);

  useEffect(() => {
    const onOnline = () => { setIsOnline(true); syncQueue(); };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const queueLog = useCallback(async (log: Omit<QueuedLog, 'id' | 'queuedAt'>) => {
    const entry: QueuedLog = {
      ...log,
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      queuedAt: Date.now(),
    };
    await addToQueue(entry);
    // Avisar a las demás instancias del hook (p. ej. el banner) que el contador cambió
    window.dispatchEvent(new Event(QUEUE_EVENT));
    await refreshCount();
  }, [refreshCount]);

  const syncQueue = useCallback(async () => {
    if (syncInProgress) return;
    const items = await getAllQueued().catch(() => []);
    if (items.length === 0) return;

    syncInProgress = true;
    setSyncing(true);
    let synced = 0;

    try {
      for (const item of items) {
        const { id, queuedAt, ...log } = item;
        const { error } = await supabase
          .from('exercise_logs')
          .upsert(log, { onConflict: 'user_id,exercise_id,fecha,serie_numero' });

        if (!error) {
          await removeFromQueue(id);
          synced++;
        }
      }
    } finally {
      syncInProgress = false;
      setSyncing(false);
      window.dispatchEvent(new Event(QUEUE_EVENT));
      await refreshCount();
    }

    if (synced > 0) {
      toast.success(`${synced} registro${synced > 1 ? 's' : ''} sincronizado${synced > 1 ? 's' : ''} ✓`);
    }
  }, [refreshCount]);

  return { isOnline, pendingCount, queueLog, syncQueue, syncing };
}
