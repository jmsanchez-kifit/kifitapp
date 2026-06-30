import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Users, Shield, UserCheck, Search, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { MasterCodeCard } from '@/components/admin/MasterCodeCard';

type AppRole = 'alumno' | 'coach' | 'admin';

interface UserWithRole {
  id: string;
  nombre: string;
  email: string;
  role: AppRole;
  created_at: string;
}

const ROLE_COLORS: Record<AppRole, string> = {
  admin: 'bg-destructive/10 text-destructive',
  coach: 'bg-primary/10 text-primary',
  alumno: 'bg-secondary text-secondary-foreground',
};

const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Admin',
  coach: 'Coach',
  alumno: 'Alumno',
};

export default function Usuarios() {
  const [users, setUsers] = useState<UserWithRole[]>([]);
  const [filteredUsers, setFilteredUsers] = useState<UserWithRole[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [editingUser, setEditingUser] = useState<UserWithRole | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, nombre, email, created_at')
      .order('created_at', { ascending: false });

    const { data: roles } = await supabase
      .from('user_roles')
      .select('user_id, role');

    if (profiles && roles) {
      const rolePriority = (r: AppRole) => (r === 'admin' ? 1 : r === 'coach' ? 2 : 3);
      const usersWithRoles: UserWithRole[] = profiles.map((profile) => {
        const userRoles = roles.filter((r) => r.user_id === profile.id);
        const top = [...userRoles].sort(
          (a, b) => rolePriority(a.role as AppRole) - rolePriority(b.role as AppRole)
        )[0];
        return {
          ...profile,
          role: (top?.role as AppRole) || 'alumno',
        };
      });
      setUsers(usersWithRoles);
      setFilteredUsers(usersWithRoles);
    }

    setLoading(false);
  };

  useEffect(() => {
    let filtered = users;

    if (search) {
      const searchLower = search.toLowerCase();
      filtered = filtered.filter(
        (u) =>
          u.nombre.toLowerCase().includes(searchLower) ||
          u.email.toLowerCase().includes(searchLower)
      );
    }

    if (roleFilter !== 'all') {
      filtered = filtered.filter((u) => u.role === roleFilter);
    }

    setFilteredUsers(filtered);
  }, [search, roleFilter, users]);

  const handleEditUser = (user: UserWithRole) => {
    setEditingUser({ ...user });
    setIsDialogOpen(true);
  };

  const handleSaveRole = async () => {
    if (!editingUser) return;

    // First, delete existing role
    await supabase
      .from('user_roles')
      .delete()
      .eq('user_id', editingUser.id);

    // Then insert new role
    const { error } = await supabase
      .from('user_roles')
      .insert({
        user_id: editingUser.id,
        role: editingUser.role,
      });

    if (error) {
      toast.error('Error al actualizar rol');
      return;
    }

    setUsers((prev) =>
      prev.map((u) => (u.id === editingUser.id ? editingUser : u))
    );

    toast.success('Rol actualizado');
    setIsDialogOpen(false);
    setEditingUser(null);
  };

  const stats = {
    total: users.length,
    admins: users.filter((u) => u.role === 'admin').length,
    coaches: users.filter((u) => u.role === 'coach').length,
    alumnos: users.filter((u) => u.role === 'alumno').length,
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="font-display text-3xl font-bold flex items-center gap-3">
          <Users className="w-8 h-8 text-primary" />
          Gestión de Usuarios
        </h1>
        <p className="text-muted-foreground mt-1">
          Administra usuarios y asigna roles
        </p>
      </div>


      <MasterCodeCard />

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="stat-card">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="text-2xl font-bold">{stats.total}</p>
        </div>
        <div className="stat-card">
          <p className="text-sm text-muted-foreground">Admins</p>
          <p className="text-2xl font-bold">{stats.admins}</p>
        </div>
        <div className="stat-card">
          <p className="text-sm text-muted-foreground">Coaches</p>
          <p className="text-2xl font-bold">{stats.coaches}</p>
        </div>
        <div className="stat-card">
          <p className="text-sm text-muted-foreground">Alumnos</p>
          <p className="text-2xl font-bold">{stats.alumnos}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
          <Input
            placeholder="Buscar por nombre o email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={roleFilter} onValueChange={setRoleFilter}>
          <SelectTrigger className="w-[150px]">
            <SelectValue placeholder="Rol" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="admin">Admin</SelectItem>
            <SelectItem value="coach">Coach</SelectItem>
            <SelectItem value="alumno">Alumno</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Users table */}
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-secondary/50">
              <tr>
                <th className="text-left py-4 px-6 text-sm font-medium text-muted-foreground">Usuario</th>
                <th className="text-left py-4 px-6 text-sm font-medium text-muted-foreground">Email</th>
                <th className="text-left py-4 px-6 text-sm font-medium text-muted-foreground">Rol</th>
                <th className="text-left py-4 px-6 text-sm font-medium text-muted-foreground">Creado</th>
                <th className="text-right py-4 px-6 text-sm font-medium text-muted-foreground">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((user) => (
                <tr key={user.id} className="border-t border-border hover:bg-accent/50 transition-colors">
                  <td className="py-4 px-6">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                        <span className="font-medium text-primary">
                          {user.nombre.charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <span className="font-medium">{user.nombre}</span>
                    </div>
                  </td>
                  <td className="py-4 px-6 text-muted-foreground">{user.email}</td>
                  <td className="py-4 px-6">
                    <span className={cn('px-3 py-1 rounded-full text-xs font-medium', ROLE_COLORS[user.role])}>
                      {ROLE_LABELS[user.role]}
                    </span>
                  </td>
                  <td className="py-4 px-6 text-sm text-muted-foreground">
                    {new Date(user.created_at).toLocaleDateString('es-CL')}
                  </td>
                  <td className="py-4 px-6 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEditUser(user)}
                    >
                      <Edit className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar rol de usuario</DialogTitle>
          </DialogHeader>
          {editingUser && (
            <div className="space-y-4">
              <div className="flex items-center gap-3 p-4 bg-secondary/50 rounded-lg">
                <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                  <span className="font-bold text-primary text-lg">
                    {editingUser.nombre.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div>
                  <p className="font-semibold">{editingUser.nombre}</p>
                  <p className="text-sm text-muted-foreground">{editingUser.email}</p>
                </div>
              </div>

              <div>
                <label className="text-sm font-medium mb-2 block">Rol</label>
                <Select
                  value={editingUser.role}
                  onValueChange={(value: AppRole) =>
                    setEditingUser({ ...editingUser, role: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="alumno">
                      <div className="flex items-center gap-2">
                        <UserCheck className="w-4 h-4" />
                        Alumno
                      </div>
                    </SelectItem>
                    <SelectItem value="coach">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4" />
                        Coach
                      </div>
                    </SelectItem>
                    <SelectItem value="admin">
                      <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4" />
                        Admin
                      </div>
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button variant="gym" onClick={handleSaveRole}>
                  Guardar cambios
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
