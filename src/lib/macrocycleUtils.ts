// Macro cycle phase definitions based on progressive overload model
export interface MacroPhase {
  name: string;
  objective: string;
  repRange: string;
  color: string;
  description: string;
}

export const MACRO_PHASES: MacroPhase[] = [
  { name: 'Hipertrofia', objective: 'Aumento de masa muscular', repRange: '10 - 12', color: 'text-blue-500', description: 'Semana de volumen alto con repeticiones moderadas-altas.' },
  { name: 'Fuerza Submáxima', objective: 'Desarrollo de fuerza', repRange: '8 - 10', color: 'text-green-500', description: 'Transición hacia cargas más pesadas con menos repeticiones.' },
  { name: 'Fuerza', objective: 'Fuerza máxima', repRange: '6 - 8', color: 'text-yellow-500', description: 'Trabajo con cargas pesadas y repeticiones bajas.' },
  { name: 'Fuerza Máx + Contraste', objective: 'Potencia y explosividad', repRange: '3 - 6', color: 'text-orange-500', description: 'Máxima intensidad con contraste de velocidad.' },
  { name: 'Descarga', objective: 'Recuperación activa', repRange: '-50% Carga', color: 'text-purple-500', description: 'Semana de descarga para recuperación y supercompensación.' },
];

// A full macro cycle = 4 training weeks + 1 deload week = 5 weeks
const WEEKS_PER_CYCLE = 5;

export function getCurrentPhase(programStartDate: string, currentDate: Date = new Date()): MacroPhase {
  const start = new Date(programStartDate);
  const diffMs = currentDate.getTime() - start.getTime();
  const diffWeeks = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
  
  if (diffWeeks < 0) return MACRO_PHASES[0]; // hasn't started yet
  
  const weekInCycle = diffWeeks % WEEKS_PER_CYCLE;
  
  // Week 0 = Hipertrofia, 1 = Fuerza Sub, 2 = Fuerza, 3 = Fuerza Max, 4 = Descarga
  return MACRO_PHASES[Math.min(weekInCycle, MACRO_PHASES.length - 1)];
}

export function getCurrentMacroNumber(programStartDate: string, currentDate: Date = new Date()): number {
  const start = new Date(programStartDate);
  const diffMs = currentDate.getTime() - start.getTime();
  const diffWeeks = Math.floor(diffMs / (7 * 24 * 60 * 60 * 1000));
  
  if (diffWeeks < 0) return 1;
  return Math.floor(diffWeeks / WEEKS_PER_CYCLE) + 1;
}

export function getPhaseByName(name: string): MacroPhase | undefined {
  return MACRO_PHASES.find(p => p.name === name);
}
