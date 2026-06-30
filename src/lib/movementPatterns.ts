export type MovementPattern =
  | 'empuje_horizontal'
  | 'empuje_vertical'
  | 'traccion_horizontal'
  | 'traccion_vertical'
  | 'dominante_cadera'
  | 'dominante_rodilla'
  | 'core'
  | 'unilateral'
  | 'monoarticular'
  | 'pliometria'
  | 'cardio';

export const PATTERN_LABELS: Record<MovementPattern, string> = {
  empuje_horizontal: 'Empuje horizontal',
  empuje_vertical: 'Empuje vertical',
  traccion_horizontal: 'Tracción horizontal',
  traccion_vertical: 'Tracción vertical',
  dominante_cadera: 'Dominante de cadera',
  dominante_rodilla: 'Dominante de rodilla',
  core: 'Core',
  unilateral: 'Unilateral',
  monoarticular: 'Monoarticular',
  pliometria: 'Pliometría',
  cardio: 'Cardio',
};

export const PATTERN_OPTIONS: MovementPattern[] = [
  'empuje_horizontal',
  'empuje_vertical',
  'traccion_horizontal',
  'traccion_vertical',
  'dominante_cadera',
  'dominante_rodilla',
  'core',
  'unilateral',
  'monoarticular',
  'pliometria',
  'cardio',
];

export interface CatalogItem {
  nombre: string;
  patrones: MovementPattern[];
}

export const EXERCISE_CATALOG: CatalogItem[] = [
  // Empuje horizontal
  { nombre: 'Press banca con barra', patrones: ['empuje_horizontal'] },
  { nombre: 'Press banca con mancuernas', patrones: ['empuje_horizontal'] },
  { nombre: 'Press banca inclinado', patrones: ['empuje_horizontal'] },
  { nombre: 'Push-up', patrones: ['empuje_horizontal'] },
  { nombre: 'Press en máquina', patrones: ['empuje_horizontal'] },
  { nombre: 'Fondos en paralelas', patrones: ['empuje_horizontal'] },

  // Empuje vertical
  { nombre: 'Press militar con barra', patrones: ['empuje_vertical'] },
  { nombre: 'Press militar con mancuernas', patrones: ['empuje_vertical'] },
  { nombre: 'Press Arnold', patrones: ['empuje_vertical'] },
  { nombre: 'Pike push-up', patrones: ['empuje_vertical'] },
  { nombre: 'Push press', patrones: ['empuje_vertical', 'pliometria'] },

  // Tracción horizontal
  { nombre: 'Remo con barra', patrones: ['traccion_horizontal'] },
  { nombre: 'Remo con mancuerna', patrones: ['traccion_horizontal', 'unilateral'] },
  { nombre: 'Remo en máquina', patrones: ['traccion_horizontal'] },
  { nombre: 'Remo invertido (TRX)', patrones: ['traccion_horizontal'] },
  { nombre: 'Face pull', patrones: ['traccion_horizontal'] },

  // Tracción vertical
  { nombre: 'Dominadas', patrones: ['traccion_vertical'] },
  { nombre: 'Dominadas asistidas', patrones: ['traccion_vertical'] },
  { nombre: 'Jalón al pecho', patrones: ['traccion_vertical'] },
  { nombre: 'Jalón agarre neutro', patrones: ['traccion_vertical'] },

  // Dominante cadera
  { nombre: 'Peso muerto convencional', patrones: ['dominante_cadera'] },
  { nombre: 'Peso muerto rumano', patrones: ['dominante_cadera'] },
  { nombre: 'Peso muerto sumo', patrones: ['dominante_cadera'] },
  { nombre: 'Hip thrust con barra', patrones: ['dominante_cadera'] },
  { nombre: 'Puente de glúteo', patrones: ['dominante_cadera'] },
  { nombre: 'Good morning', patrones: ['dominante_cadera'] },
  { nombre: 'Kettlebell swing', patrones: ['dominante_cadera', 'pliometria'] },

  // Dominante rodilla
  { nombre: 'Sentadilla con barra', patrones: ['dominante_rodilla'] },
  { nombre: 'Sentadilla frontal', patrones: ['dominante_rodilla'] },
  { nombre: 'Sentadilla goblet', patrones: ['dominante_rodilla'] },
  { nombre: 'Sentadilla búlgara', patrones: ['dominante_rodilla', 'unilateral'] },
  { nombre: 'Zancadas', patrones: ['dominante_rodilla', 'unilateral'] },
  { nombre: 'Step-up', patrones: ['dominante_rodilla', 'unilateral'] },
  { nombre: 'Prensa 45°', patrones: ['dominante_rodilla'] },

  // Core
  { nombre: 'Plancha frontal', patrones: ['core'] },
  { nombre: 'Plancha lateral', patrones: ['core'] },
  { nombre: 'Dead bug', patrones: ['core'] },
  { nombre: 'Hollow hold', patrones: ['core'] },
  { nombre: 'Pallof press', patrones: ['core'] },
  { nombre: 'Crunch en polea', patrones: ['core'] },
  { nombre: 'Rueda abdominal', patrones: ['core'] },

  // Monoarticular
  { nombre: 'Curl bíceps con barra', patrones: ['monoarticular'] },
  { nombre: 'Curl martillo', patrones: ['monoarticular'] },
  { nombre: 'Tríceps en polea', patrones: ['monoarticular'] },
  { nombre: 'Extensión de tríceps', patrones: ['monoarticular'] },
  { nombre: 'Elevaciones laterales', patrones: ['monoarticular'] },
  { nombre: 'Extensión de cuádriceps', patrones: ['monoarticular'] },
  { nombre: 'Curl femoral', patrones: ['monoarticular'] },
  { nombre: 'Elevación de gemelos', patrones: ['monoarticular'] },

  // Pliometría
  { nombre: 'Box jump', patrones: ['pliometria'] },
  { nombre: 'Broad jump', patrones: ['pliometria'] },
  { nombre: 'Salto al cajón', patrones: ['pliometria'] },
  { nombre: 'Burpees', patrones: ['pliometria', 'cardio'] },
  { nombre: 'Med ball slam', patrones: ['pliometria', 'core'] },

  // Cardio
  { nombre: 'Remo (ergómetro)', patrones: ['cardio'] },
  { nombre: 'Bike erg', patrones: ['cardio'] },
  { nombre: 'Ski erg', patrones: ['cardio'] },
  { nombre: 'Sled push', patrones: ['cardio'] },
  { nombre: 'Sled pull', patrones: ['cardio'] },
  { nombre: 'Trote / running', patrones: ['cardio'] },
];

export function suggestExercises(
  pattern: MovementPattern,
  history: string[] = []
): string[] {
  const fromCatalog = EXERCISE_CATALOG
    .filter((c) => c.patrones.includes(pattern))
    .map((c) => c.nombre);

  // Combine: history first (recientes/aprendidos del grupo), luego catálogo, sin duplicar
  const seen = new Set<string>();
  const out: string[] = [];
  for (const n of [...history, ...fromCatalog]) {
    const key = n.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(n);
  }
  return out.slice(0, 20);
}

export function normalizeExerciseName(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
