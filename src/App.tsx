import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useActiveMembership } from "@/hooks/useActiveMembership";
import { PlanVencido } from "@/components/PlanVencido";

// Páginas críticas — carga inmediata
import Auth from "./pages/Auth";
import AuthCodigo from "./pages/AuthCodigo";
import Dashboard from "./pages/Dashboard";
import Entrenar from "./pages/Entrenar";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";

// Páginas secundarias — lazy loading (se cargan solo cuando el usuario navega)
const Planificacion = lazy(() => import("./pages/Planificacion"));
const Progreso = lazy(() => import("./pages/Progreso"));
const Perfil = lazy(() => import("./pages/Perfil"));
const MisPremios = lazy(() => import("./pages/MisPremios"));
const InfoDeportiva = lazy(() => import("./pages/InfoDeportiva"));
const Comunidad = lazy(() => import("./pages/Comunidad"));

// Páginas de admin/coach — lazy loading (incluyen Excel/PDF)
const ImportarCompras = lazy(() => import("./pages/ImportarCompras"));
const Planificaciones = lazy(() => import("./pages/Planificaciones"));
const Alumnos = lazy(() => import("./pages/Alumnos"));
const Usuarios = lazy(() => import("./pages/Usuarios"));
const Grupos = lazy(() => import("./pages/Grupos"));
const CargarPlanificacion = lazy(() => import("./pages/CargarPlanificacion"));
const Muro = lazy(() => import("./pages/Muro"));
const Metricas = lazy(() => import("./pages/Metricas"));
const Premios = lazy(() => import("./pages/Premios"));
const Canjear = lazy(() => import("./pages/Canjear"));
const Proyeccion = lazy(() => import("./pages/Proyeccion"));
const Notificaciones = lazy(() => import("./pages/Notificaciones"));

function PageLoader() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,        // 1 minuto: no re-fetch si los datos son recientes
      gcTime: 5 * 60 * 1000,       // 5 minutos en caché tras desmontar
      retry: (failureCount, error: any) => {
        // No reintentar en errores de autenticación o permisos
        if (error?.status === 401 || error?.status === 403) return false;
        return failureCount < 2;
      },
      refetchOnWindowFocus: false, // evitar re-fetch al volver al tab
    },
  },
});

function ProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles?: string[] }) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  if (!role) {
    return <Navigate to="/auth/codigo" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

function MembershipGuard({ children }: { children: React.ReactNode }) {
  const { role } = useAuth();
  const { hasAccess, isLoading } = useActiveMembership();

  if (role !== 'alumno') return <>{children}</>;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (!hasAccess) return <PlanVencido />;

  return <>{children}</>;
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/auth" element={<PublicRoute><Auth /></PublicRoute>} />
            <Route path="/auth/codigo" element={<AuthCodigo />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            
            <Route element={<ProtectedRoute><ErrorBoundary><AppLayout /></ErrorBoundary></ProtectedRoute>}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/entrenar" element={<MembershipGuard><Entrenar /></MembershipGuard>} />
              <Route path="/planificacion" element={<MembershipGuard><Suspense fallback={<PageLoader />}><Planificacion /></Suspense></MembershipGuard>} />
              <Route path="/info-deportiva" element={<Suspense fallback={<PageLoader />}><InfoDeportiva /></Suspense>} />
              <Route path="/progreso" element={<Suspense fallback={<PageLoader />}><Progreso /></Suspense>} />
              <Route path="/perfil" element={<Suspense fallback={<PageLoader />}><Perfil /></Suspense>} />
              <Route path="/mis-premios" element={<Suspense fallback={<PageLoader />}><MisPremios /></Suspense>} />
              <Route path="/planificaciones" element={<ProtectedRoute allowedRoles={['coach', 'admin']}><Suspense fallback={<PageLoader />}><Planificaciones /></Suspense></ProtectedRoute>} />
              <Route path="/alumnos" element={<ProtectedRoute allowedRoles={['coach', 'admin']}><Suspense fallback={<PageLoader />}><Alumnos /></Suspense></ProtectedRoute>} />
              <Route path="/usuarios" element={<ProtectedRoute allowedRoles={['admin']}><Suspense fallback={<PageLoader />}><Usuarios /></Suspense></ProtectedRoute>} />
              <Route path="/grupos" element={<ProtectedRoute allowedRoles={['admin']}><Suspense fallback={<PageLoader />}><Grupos /></Suspense></ProtectedRoute>} />
              <Route path="/cargar-planificacion" element={<ProtectedRoute allowedRoles={['admin', 'coach']}><Suspense fallback={<PageLoader />}><CargarPlanificacion /></Suspense></ProtectedRoute>} />
              <Route path="/muro" element={<ProtectedRoute allowedRoles={['admin']}><Suspense fallback={<PageLoader />}><Muro /></Suspense></ProtectedRoute>} />
              <Route path="/metricas" element={<ProtectedRoute allowedRoles={['coach', 'admin']}><Suspense fallback={<PageLoader />}><Metricas /></Suspense></ProtectedRoute>} />
              <Route path="/premios" element={<ProtectedRoute allowedRoles={['admin']}><Suspense fallback={<PageLoader />}><Premios /></Suspense></ProtectedRoute>} />
              <Route path="/canjear" element={<ProtectedRoute allowedRoles={['admin', 'coach']}><Suspense fallback={<PageLoader />}><Canjear /></Suspense></ProtectedRoute>} />
              <Route path="/proyeccion" element={<ProtectedRoute allowedRoles={['coach', 'admin']}><Suspense fallback={<PageLoader />}><Proyeccion /></Suspense></ProtectedRoute>} />
              <Route path="/notificaciones" element={<ProtectedRoute allowedRoles={['admin']}><Suspense fallback={<PageLoader />}><Notificaciones /></Suspense></ProtectedRoute>} />
              <Route path="/comunidad" element={<Suspense fallback={<PageLoader />}><Comunidad /></Suspense>} />
              <Route path="/importar-compras" element={<ProtectedRoute allowedRoles={['admin']}><Suspense fallback={<PageLoader />}><ImportarCompras /></Suspense></ProtectedRoute>} />
            </Route>
            
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
