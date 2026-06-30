import React, { useState, useEffect, useMemo } from 'react';
import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  Dumbbell,
  Calendar,
  TrendingUp,
  ClipboardList,
  Users,
  LogOut,
  Menu,
  Home,
  Settings,
  Upload,
  BookOpen,
  Newspaper,
  BarChart3,
  Monitor,
  User,
  Trophy,
  QrCode,
  Bell,
  ChevronDown,
  Mountain,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { OfflineBanner } from '@/components/OfflineBanner';
import { cn } from '@/lib/utils';

type LinkItem = { to: string; icon: typeof Home; label: string };
type SidebarSection =
  | { kind: 'item'; link: LinkItem }
  | { kind: 'group'; id: string; label: string; items: LinkItem[] };

export function AppLayout() {
  const { user, role, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  const sections: SidebarSection[] = useMemo(() => {
    if (role === 'admin') {
      return [
        { kind: 'item', link: { to: '/dashboard', icon: Home, label: 'Inicio' } },
        {
          kind: 'group',
          id: 'admin-personas',
          label: 'Personas',
          items: [
            { to: '/alumnos', icon: Users, label: 'Alumnos' },
            { to: '/usuarios', icon: Settings, label: 'Usuarios' },
            { to: '/grupos', icon: Settings, label: 'Grupos' },
          ],
        },
        {
          kind: 'group',
          id: 'admin-planif',
          label: 'Planificación',
          items: [
            { to: '/planificaciones', icon: ClipboardList, label: 'Planificaciones' },
            { to: '/cargar-planificacion', icon: Upload, label: 'Cargar Excel' },
            { to: '/proyeccion', icon: Monitor, label: 'Proyectar' },
          ],
        },
        {
          kind: 'group',
          id: 'admin-comunicacion',
          label: 'Comunicación',
          items: [
            { to: '/muro', icon: Newspaper, label: 'Muro' },
            { to: '/comunidad', icon: Mountain, label: 'Comunidad' },
            { to: '/notificaciones', icon: Bell, label: 'Notificaciones' },
          ],
        },
        {
          kind: 'group',
          id: 'admin-premios',
          label: 'Premios',
          items: [
            { to: '/premios', icon: Trophy, label: 'Premios' },
            { to: '/canjear', icon: QrCode, label: 'Canjear' },
          ],
        },
        {
          kind: 'group',
          id: 'admin-analisis',
          label: 'Análisis',
          items: [{ to: '/metricas', icon: BarChart3, label: 'Métricas' }],
        },
      ];
    }
    if (role === 'coach') {
      return [
        { kind: 'item', link: { to: '/dashboard', icon: Home, label: 'Inicio' } },
        {
          kind: 'group',
          id: 'coach-alumnos',
          label: 'Alumnos',
          items: [
            { to: '/alumnos', icon: Users, label: 'Alumnos' },
            { to: '/metricas', icon: BarChart3, label: 'Métricas' },
          ],
        },
        {
          kind: 'group',
          id: 'coach-planif',
          label: 'Planificación',
          items: [
            { to: '/planificaciones', icon: ClipboardList, label: 'Planificaciones' },
            { to: '/proyeccion', icon: Monitor, label: 'Proyectar' },
          ],
        },
        {
          kind: 'group',
          id: 'coach-comunidad',
          label: 'Comunidad',
          items: [{ to: '/comunidad', icon: Mountain, label: 'Comunidad' }],
        },
        {
          kind: 'group',
          id: 'coach-premios',
          label: 'Premios',
          items: [{ to: '/canjear', icon: QrCode, label: 'Canjear' }],
        },
      ];
    }
    // alumno
    return [
      { kind: 'item', link: { to: '/dashboard', icon: Home, label: 'Inicio' } },
      {
        kind: 'group',
        id: 'alumno-entrenamiento',
        label: 'Entrenamiento',
        items: [
          { to: '/planificacion', icon: Calendar, label: 'Planificación' },
          { to: '/entrenar', icon: Dumbbell, label: 'Entrenar' },
          { to: '/progreso', icon: TrendingUp, label: 'Progreso' },
        ],
      },
      {
        kind: 'group',
        id: 'alumno-comunidad',
        label: 'Comunidad',
        items: [
          { to: '/comunidad', icon: Mountain, label: 'Comunidad' },
          { to: '/mis-premios', icon: Trophy, label: 'Mis premios' },
          { to: '/info-deportiva', icon: BookOpen, label: 'Info KIFIT' },
        ],
      },
      {
        kind: 'group',
        id: 'alumno-cuenta',
        label: 'Cuenta',
        items: [{ to: '/perfil', icon: User, label: 'Mi perfil' }],
      },
    ];
  }, [role]);

  // Open state per group, persisted in localStorage. Active group opens automatically.
  const storageKey = `kifit-sidebar-open:${role ?? 'guest'}`;
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      const saved: Record<string, boolean> = raw ? JSON.parse(raw) : {};
      const next: Record<string, boolean> = { ...saved };
      // Default: every group open the first time
      for (const s of sections) {
        if (s.kind === 'group' && next[s.id] === undefined) next[s.id] = true;
      }
      // Force-open group that contains the active route
      for (const s of sections) {
        if (s.kind === 'group' && s.items.some((i) => location.pathname.startsWith(i.to))) {
          next[s.id] = true;
        }
      }
      setOpenMap(next);
    } catch {
      const next: Record<string, boolean> = {};
      for (const s of sections) if (s.kind === 'group') next[s.id] = true;
      setOpenMap(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role, location.pathname]);

  const toggleGroup = (id: string) => {
    setOpenMap((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
  };

  const NavItem = ({ to, icon: Icon, label, nested = false }: LinkItem & { nested?: boolean }) => (
    <NavLink
      to={to}
      onClick={() => setSidebarOpen(false)}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-3 rounded-lg transition-all duration-200',
          nested ? 'px-3 py-2 ml-2 text-sm' : 'px-4 py-3',
          isActive
            ? 'bg-primary text-primary-foreground shadow-glow'
            : 'text-sidebar-foreground hover:bg-sidebar-accent'
        )
      }
    >
      <Icon className={cn(nested ? 'w-4 h-4' : 'w-5 h-5')} />
      <span className="font-medium">{label}</span>
    </NavLink>
  );

  return (
    <div className="min-h-screen flex bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-foreground/50 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 bg-sidebar transform transition-transform duration-300 lg:translate-x-0 lg:static lg:z-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo */}
          <div className="p-6 border-b border-sidebar-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center shadow-glow">
                <Dumbbell className="w-6 h-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold text-sidebar-foreground">KIFIT</h1>
                <p className="text-xs text-sidebar-foreground/60 capitalize">{role || 'Usuario'}</p>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {sections.map((section) => {
              if (section.kind === 'item') {
                return <NavItem key={section.link.to} {...section.link} />;
              }
              const open = openMap[section.id] ?? true;
              return (
                <div key={section.id} className="space-y-1">
                  <button
                    type="button"
                    onClick={() => toggleGroup(section.id)}
                    className="w-full flex items-center justify-between px-4 py-2 rounded-lg text-[11px] uppercase tracking-widest font-semibold text-sidebar-foreground/60 hover:text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors"
                  >
                    <span>{section.label}</span>
                    <ChevronDown
                      className={cn(
                        'w-4 h-4 transition-transform',
                        open ? 'rotate-0' : '-rotate-90'
                      )}
                    />
                  </button>
                  {open && (
                    <div className="space-y-1">
                      {section.items.map((item) => (
                        <NavItem key={item.to} {...item} nested />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* User section */}
          <div className="p-4 border-t border-sidebar-border">
            <div className="flex items-center gap-3 px-4 py-2 mb-2">
              <div className="w-8 h-8 rounded-full bg-sidebar-accent flex items-center justify-center">
                <span className="text-sm font-medium text-sidebar-foreground">
                  {user?.email?.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-sidebar-foreground truncate">
                  {user?.email}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              className="w-full justify-start text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-foreground"
              onClick={handleSignOut}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Cerrar sesión
            </Button>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 flex flex-col min-h-screen min-w-0">
        {/* Mobile header */}
        <header className="lg:hidden sticky top-0 z-30 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b border-border">
          <div className="flex items-center justify-between px-4 h-16">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg hover:bg-accent"
            >
              <Menu className="w-6 h-6" />
            </button>
            <div className="flex items-center gap-2">
              <Dumbbell className="w-6 h-6 text-primary" />
              <span className="font-display font-bold">KIFIT</span>
            </div>
            <NotificationBell />
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 lg:p-8 min-w-0 overflow-x-hidden pb-24 lg:pb-8">
          <Outlet />
        </main>
      </div>

      {/* Bottom navigation - solo móvil */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-t border-border">
        <div className="flex items-stretch h-16">
          {role === 'alumno' && (
            <>
              <BottomNavItem to="/dashboard" icon={Home} label="Inicio" />
              <BottomNavItem to="/comunidad" icon={Mountain} label="Comunidad" />
              <BottomNavItem to="/entrenar" icon={Dumbbell} label="Entrenar" highlight />
              <BottomNavItem to="/progreso" icon={TrendingUp} label="Progreso" />
              <BottomNavItem to="/perfil" icon={User} label="Perfil" />
            </>
          )}
          {role === 'coach' && (
            <>
              <BottomNavItem to="/dashboard" icon={Home} label="Inicio" />
              <BottomNavItem to="/alumnos" icon={Users} label="Alumnos" />
              <BottomNavItem to="/planificaciones" icon={ClipboardList} label="Planes" highlight />
              <BottomNavItem to="/metricas" icon={BarChart3} label="Métricas" />
            </>
          )}
          {role === 'admin' && (
            <>
              <BottomNavItem to="/dashboard" icon={Home} label="Inicio" />
              <BottomNavItem to="/alumnos" icon={Users} label="Alumnos" />
              <BottomNavItem to="/planificaciones" icon={ClipboardList} label="Planes" highlight />
              <BottomNavItem to="/muro" icon={Newspaper} label="Muro" />
              <BottomNavItem to="/metricas" icon={BarChart3} label="Métricas" />
            </>
          )}
        </div>
      </nav>

      <OfflineBanner />
    </div>
  );
}

function BottomNavItem({
  to,
  icon: Icon,
  label,
  highlight = false,
}: {
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  highlight?: boolean;
}) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn(
          'flex-1 flex flex-col items-center justify-center gap-1 transition-colors',
          highlight
            ? isActive
              ? 'text-primary'
              : 'text-muted-foreground'
            : isActive
            ? 'text-primary'
            : 'text-muted-foreground'
        )
      }
    >
      {({ isActive }) => (
        <>
          <div
            className={cn(
              'flex items-center justify-center rounded-2xl transition-all',
              highlight
                ? 'w-12 h-8 -mt-4 bg-primary shadow-glow'
                : 'w-10 h-7',
              highlight && isActive && 'scale-105'
            )}
          >
            <Icon
              className={cn(
                highlight ? 'w-5 h-5 text-primary-foreground' : 'w-5 h-5',
                !highlight && isActive && 'text-primary'
              )}
            />
          </div>
          <span className={cn('text-[10px] font-medium', highlight && 'text-[9px]')}>{label}</span>
        </>
      )}
    </NavLink>
  );
}
