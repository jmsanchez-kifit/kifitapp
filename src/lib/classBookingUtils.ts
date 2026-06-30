// Utilidades de fechas/zona horaria Chile para reservas de clases.
// Trabajamos con fechas YYYY-MM-DD y horas HH:MM:SS, interpretadas como hora Chile.

export const DAYS_ES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const DAYS_ES_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

/** Devuelve el lunes (YYYY-MM-DD) de la semana que contiene la fecha local actual de Chile. */
export function getChileMondayISO(base?: Date): string {
  const now = base ?? new Date();
  // Hora local de Chile vía Intl
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = fmt.formatToParts(now);
  const y = Number(parts.find((p) => p.type === 'year')!.value);
  const m = Number(parts.find((p) => p.type === 'month')!.value);
  const d = Number(parts.find((p) => p.type === 'day')!.value);
  // Construimos a partir de UTC para evitar TZ del runtime
  const localDate = new Date(Date.UTC(y, m - 1, d));
  const day = localDate.getUTCDay(); // 0=Dom..6=Sáb
  const diff = day === 0 ? -6 : 1 - day; // a lunes
  localDate.setUTCDate(localDate.getUTCDate() + diff);
  return localDate.toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** Combina fecha YYYY-MM-DD + hora HH:MM(:SS) interpretadas en Chile a Date UTC. */
export function chileDateTimeToDate(fechaISO: string, horaISO: string): Date {
  const [y, mo, d] = fechaISO.split('-').map(Number);
  const [h, mi, s] = horaISO.split(':').map((v) => Number(v ?? 0));
  // Offset Chile: usamos Intl para obtener offset real en esa fecha
  // Truco: construir Date en UTC con esos campos y restar offset real Chile en esa fecha.
  const asUTC = new Date(Date.UTC(y, mo - 1, d, h, mi, s || 0));
  // Offset real de Chile en esa fecha
  const tzString = asUTC.toLocaleString('en-US', { timeZone: 'America/Santiago' });
  const localChile = new Date(tzString);
  const diffMs = asUTC.getTime() - localChile.getTime();
  return new Date(asUTC.getTime() + diffMs);
}

export function hoursUntil(date: Date): number {
  return (date.getTime() - Date.now()) / 36e5;
}

export function formatHora(hora: string): string {
  return hora.slice(0, 5);
}

export function formatFechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return `${date.getUTCDate()}/${date.getUTCMonth() + 1}`;
}
