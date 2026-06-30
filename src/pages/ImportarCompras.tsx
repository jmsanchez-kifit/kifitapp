import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Upload, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

interface PurchaseRow {
  rut: string;
  usuario: string;
  plan: string;
  planTipo: string;
  renovacion: string;
  fecha: string;
  orden: string;
  servicio: string;
  estado: string;
  planFin: string;
}

function mapPlanTipo(plan: string): string {
  const p = plan.toLowerCase();
  if (p.includes('2 x') || p.includes('2x')) return '2x';
  if (p.includes('3 x') || p.includes('3x')) return '3x';
  if (p.includes('5 x') || p.includes('5x')) return '5x';
  return 'otro';
}

function calcularPlanFin(fechaStr: string, renovacion: string): string {
  const [datePart] = fechaStr.split(' ');
  const [day, month, year] = datePart.split('/');
  const fin = new Date(`${year}-${month}-${day}`);
  if (renovacion.includes('1 semana')) fin.setDate(fin.getDate() + 7);
  else if (renovacion.includes('2 meses')) fin.setMonth(fin.getMonth() + 2);
  else if (renovacion.includes('3 meses')) fin.setMonth(fin.getMonth() + 3);
  else fin.setMonth(fin.getMonth() + 1);
  return fin.toLocaleDateString('es-CL');
}

function parseTSV(raw: string): PurchaseRow[] {
  const lines = raw.trim().split('\n').filter(Boolean);
  // La primera línea es el encabezado, la saltamos
  const dataLines = lines[0].toLowerCase().includes('id mensual') ? lines.slice(1) : lines;
  const rows: PurchaseRow[] = [];

  for (const line of dataLines) {
    const cols = line.split('\t');
    if (cols.length < 13) continue;

    const estado = cols[12]?.trim();
    if (estado !== 'AUTHORIZED' && estado !== 'OK') continue;

    const rut = cols[2]?.trim();
    const orden = cols[7]?.trim();
    const fecha = cols[1]?.trim();
    if (!rut || !orden || !fecha) continue;

    const plan = cols[5]?.trim() ?? '';
    const renovacion = cols[6]?.trim() ?? '';

    rows.push({
      rut,
      usuario: cols[3]?.trim() ?? '',
      plan,
      planTipo: mapPlanTipo(plan),
      renovacion,
      fecha,
      orden,
      servicio: cols[4]?.trim() ?? '',
      estado,
      planFin: calcularPlanFin(fecha, renovacion),
    });
  }
  return rows;
}

const PLAN_BADGE: Record<string, string> = {
  '2x': 'bg-blue-500/20 text-blue-400',
  '3x': 'bg-purple-500/20 text-purple-400',
  '5x': 'bg-primary/20 text-primary',
  'otro': 'bg-muted text-muted-foreground',
};

export default function ImportarCompras() {
  const [raw, setRaw] = useState('');
  const [preview, setPreview] = useState<PurchaseRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState<{ insertados: number; sin_usuario: number } | null>(null);

  const handlePreview = () => {
    if (!raw.trim()) {
      toast.error('Pega los datos del sistema primero');
      return;
    }
    const rows = parseTSV(raw);
    if (rows.length === 0) {
      toast.error('No se encontraron filas válidas. Verifica que hayas copiado la tabla completa.');
      return;
    }
    setPreview(rows);
    setResultado(null);
    toast.success(`${rows.length} compras listas para importar`);
  };

  const handleImport = async () => {
    if (preview.length === 0) return;
    setLoading(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const rows = preview.map(r => ({
        rut: r.rut,
        plan: r.plan,
        renovacion: r.renovacion,
        fecha: r.fecha,
        orden: r.orden,
        servicio: r.servicio,
        estado: r.estado,
      }));

      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/import-memberships`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session?.access_token}`,
            apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          },
          body: JSON.stringify({ rows }),
        }
      );

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Error al importar');

      setResultado({ insertados: data.insertados, sin_usuario: data.sin_usuario });
      setPreview([]);
      setRaw('');
      toast.success(`¡Importación exitosa! ${data.insertados} compras procesadas.`);
    } catch (err: any) {
      toast.error(err.message ?? 'Error inesperado');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold font-display">Importar Compras</h1>
        <p className="text-muted-foreground text-sm mt-1">
          Copia la tabla de compras desde tu sistema y pégala aquí. Se ignorarán automáticamente los pagos fallidos.
        </p>
      </div>

      {/* Paso 1: pegar datos */}
      {!preview.length && !resultado && (
        <div className="glass-card p-6 space-y-4">
          <p className="text-sm font-medium">Paso 1 — Pega los datos del sistema de compras</p>
          <Textarea
            placeholder="Selecciona toda la tabla en tu sistema (Ctrl+A) y pégala aquí (Ctrl+V)..."
            className="min-h-40 font-mono text-xs"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          <Button onClick={handlePreview} className="w-full" variant="gym">
            <Upload className="w-4 h-4 mr-2" />
            Previsualizar
          </Button>
        </div>
      )}

      {/* Paso 2: previsualizar y confirmar */}
      {preview.length > 0 && (
        <div className="glass-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">
              Paso 2 — Confirma las <span className="text-primary font-bold">{preview.length}</span> compras a importar
            </p>
            <Button variant="ghost" size="sm" onClick={() => { setPreview([]); }}>
              Volver
            </Button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="text-left p-3 text-muted-foreground font-medium">RUT</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Alumno</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Plan</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Duración</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Vence</th>
                  <th className="text-left p-3 text-muted-foreground font-medium">Estado</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.orden} className="border-b border-border/50 hover:bg-muted/10 transition-colors">
                    <td className="p-3 font-mono text-xs">{row.rut}</td>
                    <td className="p-3">{row.usuario}</td>
                    <td className="p-3">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${PLAN_BADGE[row.planTipo]}`}>
                        {row.planTipo === 'otro' ? row.plan : row.planTipo + '/sem'}
                      </span>
                    </td>
                    <td className="p-3 text-muted-foreground text-xs">{row.renovacion}</td>
                    <td className="p-3 text-xs">{row.planFin}</td>
                    <td className="p-3">
                      <span className="text-xs text-green-400">{row.estado}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Button onClick={handleImport} className="w-full" variant="gym" disabled={loading}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle className="w-4 h-4 mr-2" />}
            {loading ? 'Importando...' : `Importar ${preview.length} compras`}
          </Button>
        </div>
      )}

      {/* Resultado */}
      {resultado && (
        <div className="glass-card p-6 space-y-3">
          <div className="flex items-center gap-3">
            <CheckCircle className="w-6 h-6 text-green-400" />
            <h2 className="font-semibold text-lg">Importación completada</h2>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="bg-green-500/10 rounded-lg p-4 text-center">
              <p className="text-3xl font-bold text-green-400">{resultado.insertados}</p>
              <p className="text-sm text-muted-foreground mt-1">Compras procesadas</p>
            </div>
            <div className="bg-muted/30 rounded-lg p-4 text-center">
              <p className="text-3xl font-bold text-muted-foreground">{resultado.sin_usuario}</p>
              <p className="text-sm text-muted-foreground mt-1">RUTs sin usuario en la app</p>
            </div>
          </div>
          {resultado.sin_usuario > 0 && (
            <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/20 rounded-lg p-3">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Esos alumnos aún no se han registrado en KIFIT. Cuando lo hagan con su RUT, el plan quedará activo automáticamente.</span>
            </div>
          )}
          <Button variant="outline" className="w-full" onClick={() => setResultado(null)}>
            Importar otro archivo
          </Button>
        </div>
      )}
    </div>
  );
}
