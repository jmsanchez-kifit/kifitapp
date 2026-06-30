import ExcelJS from 'exceljs';

export interface ParsedExercise {
  dia: number;
  bloque: number;
  bloqueNombre: string;
  orden: number;
  nombre: string;
  series_objetivo: number;
  reps_objetivo: string;
  cargas_referencia: string;
  notas: string;
}

export interface SheetInfo {
  index: number;
  name: string;
}

export interface LoadDistributionRow {
  semana_numero: number;
  fase: string | null;
  porcentaje_carga: number;
  reps_default: string | null;
}

export function isLoadSheetName(name: string): boolean {
  const n = name.toLowerCase();
  return n.includes('carga') || n.includes('distribuc');
}

function parsePercent(raw: string): number | null {
  if (!raw) return null;
  const s = raw.toString().trim().replace(',', '.');
  const m = s.match(/(-?\d+(?:\.\d+)?)\s*%?/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (isNaN(n)) return null;
  if (n > 2) n = n / 100;
  return n;
}

export async function parseLoadDistributionSheet(
  data: ArrayBuffer,
  sheetIndex: number
): Promise<LoadDistributionRow[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);
  if (sheetIndex >= workbook.worksheets.length) return [];
  const sheet = workbook.worksheets[sheetIndex];
  const rows: LoadDistributionRow[] = [];

  sheet.eachRow((row) => {
    const cells: string[] = [];
    const maxCol = Math.max(8, row.cellCount);
    for (let i = 1; i <= maxCol; i++) cells.push(getCellText(row, i));

    let semana: number | null = null;
    for (const c of cells) {
      const t = c.trim();
      const n = parseInt(t, 10);
      if (!isNaN(n) && n >= 1 && n <= 10 && String(n) === t) { semana = n; break; }
    }
    if (semana === null) return;

    let pct: number | null = null;
    let pctIdx = -1;
    for (let i = 0; i < cells.length; i++) {
      const t = cells[i].trim();
      if (!t) continue;
      if (t.includes('%') || /^-?\d+([.,]\d+)?$/.test(t)) {
        const p = parsePercent(t);
        if (p != null && p > 0 && p <= 2 && Math.abs(p - semana) > 0.001) {
          pct = p; pctIdx = i; break;
        }
      }
    }
    if (pct === null) return;

    let reps: string | null = null;
    for (let i = 0; i < cells.length; i++) {
      if (i === pctIdx) continue;
      const c = cells[i].trim();
      if (/\d+\s*[-–]\s*\d+/.test(c)) { reps = c.replace(/\s+/g, ' '); break; }
    }

    let fase: string | null = null;
    for (const c of cells) {
      const t = c.trim();
      if (!t || /^\d+$/.test(t) || t.includes('%')) continue;
      if (/^\d+\s*[-–]\s*\d+$/.test(t)) continue;
      if (t.length > 2) { fase = t; break; }
    }

    rows.push({ semana_numero: semana, fase, porcentaje_carga: pct, reps_default: reps });
  });

  return rows;
}


const DAY_MAP: Record<string, number> = {
  'LUNES': 1,
  'MARTES': 2,
  'MIERCOLES': 3,
  'MIÉRCOLES': 3,
  'JUEVES': 4,
  'VIERNES': 5,
  'SABADO': 6,
  'SÁBADO': 6,
};

function getCellText(row: ExcelJS.Row, col: number): string {
  const cell = row.getCell(col);
  if (!cell || cell.value === null || cell.value === undefined) return '';
  if (typeof cell.value === 'object' && 'richText' in (cell.value as any)) {
    return ((cell.value as any).richText as { text: string }[])
      .map((r) => r.text)
      .join('')
      .trim();
  }
  if (typeof cell.value === 'object' && 'text' in (cell.value as any)) {
    return String((cell.value as any).text).trim();
  }
  return String(cell.value).trim();
}

export async function getAvailableSheets(data: ArrayBuffer): Promise<SheetInfo[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);
  return workbook.worksheets.map((ws, i) => ({
    index: i,
    name: ws.name,
  }));
}

export async function parseExcelSheet(
  data: ArrayBuffer,
  sheetIndex: number
): Promise<ParsedExercise[]> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(data);

  if (sheetIndex >= workbook.worksheets.length) return [];

  const sheet = workbook.worksheets[sheetIndex];
  const exercises: ParsedExercise[] = [];
  let currentDay = 0;
  let currentBlock = 0;
  let currentBlockName = '';
  let orderInBlock = 0;

  sheet.eachRow((row) => {
    const col0 = getCellText(row, 1);
    const col1 = getCellText(row, 2);
    const col2 = getCellText(row, 3);
    const col3 = getCellText(row, 4);
    const col4 = getCellText(row, 5);
    const col5 = getCellText(row, 6);
    const col6 = getCellText(row, 7);
    const col7 = getCellText(row, 8);

    const col2Upper = col2.toUpperCase();
    const dayMatch = Object.keys(DAY_MAP).find(
      (d) => col2Upper === d || col2Upper.startsWith(d)
    );
    if (dayMatch) {
      currentDay = DAY_MAP[dayMatch];
      currentBlock = 0;
      currentBlockName = '';
      orderInBlock = 0;
      return;
    }

    if (col2Upper === 'PATRÓN DE MOVIMIENTO' || col2Upper.includes('PATRÓN')) return;

    const col3Upper = col3.toUpperCase();
    if (col3Upper.startsWith('SEMANA') || col3Upper === 'EJERCICIO') return;

    if (currentDay === 0) return;

    const blockLabel = col0.trim();
    const exerciseMarker = Number.parseInt(col1, 10);
    const startsNewBlock = Boolean(blockLabel) && (
      currentBlock === 0 ||
      blockLabel !== currentBlockName ||
      (!Number.isNaN(exerciseMarker) && exerciseMarker === 1 && orderInBlock > 0)
    );

    if (startsNewBlock) {
      currentBlock += 1;
      currentBlockName = blockLabel;
      orderInBlock = 0;
    }

    const cleanName = col3.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
    if (!cleanName || currentBlock === 0) return;

    orderInBlock++;

    const series = parseInt(col4 || '0', 10) || 0;

    const noteParts: string[] = [];
    if (col2 && col2Upper !== 'ACCESORIO') {
      noteParts.push(col2);
    }
    if (col7) noteParts.push(`RIR: ${col7}`);

    const repsRaw = (col5 || '').trim();
    const repsValue = repsRaw && repsRaw !== '-' ? repsRaw : '-';

    exercises.push({
      dia: currentDay,
      bloque: currentBlock,
      bloqueNombre: currentBlockName,
      orden: orderInBlock,
      nombre: cleanName,
      series_objetivo: series || 0,
      reps_objetivo: repsValue,
      cargas_referencia: col6,
      notas: noteParts.join(' | '),
    });
  });

  return exercises;
}

// Keep backward compat
export async function parseExcelPlanificacion(
  data: ArrayBuffer,
  weekType: 'A' | 'B'
): Promise<ParsedExercise[]> {
  const sheetIndex = weekType === 'A' ? 0 : 1;
  return parseExcelSheet(data, sheetIndex);
}

export async function getAvailableWeekTypes(data: ArrayBuffer): Promise<string[]> {
  const sheets = await getAvailableSheets(data);
  return sheets.map((_, i) => String.fromCharCode(65 + i)); // A, B, C, D...
}
