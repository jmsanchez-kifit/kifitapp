export type ExerciseInputType = 'salto' | 'peso_corporal' | 'bw_lastre' | 'normal';

export type BWMode = 'bw' | 'bw_plus' | 'bw_minus' | 'banda' | 'banda_plus' | 'bw_banda';

export const BW_MODE_LABELS: Record<BWMode, string> = {
  bw: 'BW',
  bw_plus: 'BW + kg',
  bw_minus: 'BW − kg',
  banda: 'Banda',
  banda_plus: 'Banda + kg',
  bw_banda: 'BW + Banda',
};

const RX_SALTO = /salto|jump|\bcmj\b|\bsj\b|pliom|drop\s*jump|box\s*jump/i;
const RX_BAND = /el[áa]stic|banda|\bband\b/i;
const RX_LASTRE = /lastre|chaleco|cintur[oó]n|disco\s+colgante|mochila/i;
const RX_BW = /peso\s+corporal|bodyweight|\bbw\b|calistenia|flexi[oó]n|flexiones|dominada|fondos|burpee|abdominal|plancha|pull[-\s]?up|push[-\s]?up|chin[-\s]?up/i;

export function getExerciseInputType(ex: {
  nombre: string;
  notas?: string | null;
  cargas_referencia?: string | null;
}): ExerciseInputType {
  const text = `${ex.nombre} ${ex.notas ?? ''} ${ex.cargas_referencia ?? ''}`;
  if (RX_SALTO.test(text)) return 'salto';
  const isBW = RX_BW.test(text);
  const hasBand = RX_BAND.test(text);
  const hasLastre = RX_LASTRE.test(text);
  if (hasBand || (isBW && hasLastre)) return 'bw_lastre';
  if (isBW) return 'peso_corporal';
  return 'normal';
}

export function computePesoFromMode(mode: BWMode, extra: number, bw: number | null): number | null {
  const bwVal = bw ?? 0;
  switch (mode) {
    case 'bw': return bw;
    case 'bw_plus': return bwVal + (extra || 0);
    case 'bw_minus': return bwVal - (extra || 0);
    case 'banda': return 0;
    case 'banda_plus': return extra || 0;
    case 'bw_banda': return bw;
  }
}
