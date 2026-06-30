import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export const DEFAULT_BLOCK_NAMES: Record<number, string> = {
  1: 'Potenciación',
  2: 'Fuerza 1',
  3: 'Fuerza 2',
  4: 'Postre',
};

export function getDefaultBlockName(bloque: number): string {
  return DEFAULT_BLOCK_NAMES[bloque] ?? `Bloque ${bloque}`;
}

export function useGroupBlockNames(groupId: string | null | undefined) {
  const [names, setNames] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);

  const fetchNames = useCallback(async () => {
    if (!groupId) {
      setNames({});
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('group_block_names')
      .select('bloque, nombre')
      .eq('group_id', groupId);
    const map: Record<number, string> = {};
    data?.forEach((row: { bloque: number; nombre: string }) => {
      map[row.bloque] = row.nombre;
    });
    setNames(map);
    setLoading(false);
  }, [groupId]);

  useEffect(() => {
    fetchNames();
  }, [fetchNames]);

  const getName = useCallback(
    (bloque: number) => names[bloque] ?? getDefaultBlockName(bloque),
    [names]
  );

  const saveName = useCallback(
    async (bloque: number, nombre: string) => {
      if (!groupId) return { error: new Error('Sin grupo') };
      const trimmed = nombre.trim();
      if (!trimmed) return { error: new Error('Nombre vacío') };
      const { error } = await supabase
        .from('group_block_names')
        .upsert(
          { group_id: groupId, bloque, nombre: trimmed },
          { onConflict: 'group_id,bloque' }
        );
      if (!error) {
        setNames((prev) => ({ ...prev, [bloque]: trimmed }));
      }
      return { error };
    },
    [groupId]
  );

  return { names, getName, saveName, loading, refresh: fetchNames };
}
