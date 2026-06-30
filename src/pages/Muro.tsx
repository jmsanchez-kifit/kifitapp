import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { WallPostEditor } from '@/components/wall/WallPostEditor';
import { InfoCardEditor } from '@/components/wall/InfoCardEditor';

export default function Muro() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-3xl font-bold">Gestión de Contenido 📋</h1>
        <p className="text-muted-foreground mt-1">
          Gestiona las novedades y el contenido informativo para los alumnos
        </p>
      </div>

      <Tabs defaultValue="novedades" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="novedades">📢 Novedades</TabsTrigger>
          <TabsTrigger value="info">📚 Info KIFIT</TabsTrigger>
        </TabsList>
        <TabsContent value="novedades" className="mt-6">
          <WallPostEditor />
        </TabsContent>
        <TabsContent value="info" className="mt-6">
          <InfoCardEditor />
        </TabsContent>
      </Tabs>
    </div>
  );
}
