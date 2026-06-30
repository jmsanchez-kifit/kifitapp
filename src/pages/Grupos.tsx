import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Settings, Plus, Edit, Trash2, Users, UserPlus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';

interface Coach {
  id: string;
  nombre: string;
}

interface Group {
  id: string;
  nombre: string;
  descripcion: string | null;
  coach_id: string | null;
  coach_name?: string;
  member_count: number;
}

interface Alumno {
  id: string;
  nombre: string;
  email: string;
}

export default function Grupos() {
  const [groups, setGroups] = useState<Group[]>([]);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingGroup, setEditingGroup] = useState<Partial<Group> | null>(null);
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isMemberDialogOpen, setIsMemberDialogOpen] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [availableAlumnos, setAvailableAlumnos] = useState<Alumno[]>([]);
  const [groupMembers, setGroupMembers] = useState<Alumno[]>([]);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    // Fetch groups
    const { data: groupsData } = await supabase
      .from('groups')
      .select('id, nombre, descripcion, coach_id')
      .order('nombre');

    // Fetch coaches
    const { data: coachRoles } = await supabase
      .from('user_roles')
      .select('user_id')
      .in('role', ['coach', 'admin']);

    if (coachRoles) {
      const coachIds = coachRoles.map((r) => r.user_id);
      const { data: coachProfiles } = await supabase
        .from('profiles')
        .select('id, nombre')
        .in('id', coachIds);

      if (coachProfiles) {
        setCoaches(coachProfiles);
      }
    }

    if (groupsData) {
      // Get member counts
      const groupsWithCounts = await Promise.all(
        groupsData.map(async (group) => {
          const { count } = await supabase
            .from('group_members')
            .select('*', { count: 'exact', head: true })
            .eq('group_id', group.id);

          const coach = coaches.find((c) => c.id === group.coach_id);

          return {
            ...group,
            member_count: count || 0,
            coach_name: coach?.nombre,
          };
        })
      );

      setGroups(groupsWithCounts);
    }

    setLoading(false);
  };

  const handleAddGroup = () => {
    setEditingGroup({ nombre: '', descripcion: '', coach_id: null });
    setIsDialogOpen(true);
  };

  const handleEditGroup = (group: Group) => {
    setEditingGroup({ ...group });
    setIsDialogOpen(true);
  };

  const handleSaveGroup = async () => {
    if (!editingGroup?.nombre?.trim()) {
      toast.error('El nombre es requerido');
      return;
    }

    if (editingGroup.id) {
      // Update
      const { error } = await supabase
        .from('groups')
        .update({
          nombre: editingGroup.nombre,
          descripcion: editingGroup.descripcion || null,
          coach_id: editingGroup.coach_id || null,
        })
        .eq('id', editingGroup.id);

      if (error) {
        toast.error('Error al actualizar');
        return;
      }
      toast.success('Grupo actualizado');
    } else {
      // Create
      const { error } = await supabase.from('groups').insert({
        nombre: editingGroup.nombre,
        descripcion: editingGroup.descripcion || null,
        coach_id: editingGroup.coach_id || null,
      });

      if (error) {
        toast.error('Error al crear');
        return;
      }
      toast.success('Grupo creado');
    }

    setIsDialogOpen(false);
    setEditingGroup(null);
    fetchData();
  };

  const handleDeleteGroup = async (groupId: string) => {
    if (!confirm('¿Estás seguro de eliminar este grupo?')) return;

    const { error } = await supabase.from('groups').delete().eq('id', groupId);

    if (error) {
      toast.error('Error al eliminar');
      return;
    }

    toast.success('Grupo eliminado');
    fetchData();
  };

  const handleManageMembers = async (groupId: string) => {
    setSelectedGroupId(groupId);

    // Get current members
    const { data: members } = await supabase
      .from('group_members')
      .select('user_id, profiles!inner(id, nombre, email)')
      .eq('group_id', groupId);

    if (members) {
      const membersList: Alumno[] = members.map((m) => {
        const profile = m.profiles as unknown as Alumno;
        return profile;
      });
      setGroupMembers(membersList);
    }

    // Get available alumnos (not in this group)
    const { data: alumnoRoles } = await supabase
      .from('user_roles')
      .select('user_id')
      .eq('role', 'alumno');

    if (alumnoRoles) {
      const memberIds = members?.map((m) => m.user_id) || [];
      const availableIds = alumnoRoles
        .map((r) => r.user_id)
        .filter((id) => !memberIds.includes(id));

      const { data: availableProfiles } = await supabase
        .from('profiles')
        .select('id, nombre, email')
        .in('id', availableIds);

      setAvailableAlumnos(availableProfiles || []);
    }

    setIsMemberDialogOpen(true);
  };

  const handleAddMember = async (alumnoId: string) => {
    const { error } = await supabase.from('group_members').insert({
      group_id: selectedGroupId,
      user_id: alumnoId,
    });

    if (error) {
      toast.error('Error al agregar');
      return;
    }

    const alumno = availableAlumnos.find((a) => a.id === alumnoId);
    if (alumno) {
      setGroupMembers([...groupMembers, alumno]);
      setAvailableAlumnos(availableAlumnos.filter((a) => a.id !== alumnoId));
    }

    toast.success('Alumno agregado');
    fetchData();
  };

  const handleRemoveMember = async (alumnoId: string) => {
    const { error } = await supabase
      .from('group_members')
      .delete()
      .eq('group_id', selectedGroupId)
      .eq('user_id', alumnoId);

    if (error) {
      toast.error('Error al eliminar');
      return;
    }

    const alumno = groupMembers.find((a) => a.id === alumnoId);
    if (alumno) {
      setAvailableAlumnos([...availableAlumnos, alumno]);
      setGroupMembers(groupMembers.filter((a) => a.id !== alumnoId));
    }

    toast.success('Alumno eliminado del grupo');
    fetchData();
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold flex items-center gap-3">
            <Settings className="w-8 h-8 text-primary" />
            Gestión de Grupos
          </h1>
          <p className="text-muted-foreground mt-1">
            Administra los grupos y clases del gimnasio
          </p>
        </div>
        <Button variant="gym" onClick={handleAddGroup}>
          <Plus className="w-4 h-4 mr-2" />
          Crear grupo
        </Button>
      </div>

      {/* Groups grid */}
      {groups.length === 0 ? (
        <div className="glass-card p-12 text-center">
          <Settings className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Sin grupos</h2>
          <p className="text-muted-foreground mb-4">
            Crea tu primer grupo para empezar
          </p>
          <Button variant="gym" onClick={handleAddGroup}>
            <Plus className="w-4 h-4 mr-2" />
            Crear grupo
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {groups.map((group) => (
            <div key={group.id} className="glass-card p-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h3 className="font-display text-lg font-semibold">{group.nombre}</h3>
                  {group.descripcion && (
                    <p className="text-sm text-muted-foreground mt-1">{group.descripcion}</p>
                  )}
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" onClick={() => handleEditGroup(group)}>
                    <Edit className="w-4 h-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDeleteGroup(group.id)}>
                    <Trash2 className="w-4 h-4 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="space-y-2 mb-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Coach:</span>
                  <span className="font-medium">
                    {coaches.find((c) => c.id === group.coach_id)?.nombre || 'Sin asignar'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Alumnos:</span>
                  <span className="font-medium">{group.member_count}</span>
                </div>
              </div>

              <Button
                variant="outline"
                className="w-full"
                onClick={() => handleManageMembers(group.id)}
              >
                <Users className="w-4 h-4 mr-2" />
                Gestionar alumnos
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* Group edit dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingGroup?.id ? 'Editar grupo' : 'Crear grupo'}
            </DialogTitle>
          </DialogHeader>
          {editingGroup && (
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium">Nombre *</label>
                <Input
                  value={editingGroup.nombre || ''}
                  onChange={(e) =>
                    setEditingGroup({ ...editingGroup, nombre: e.target.value })
                  }
                  placeholder="Ej: Funcional 7AM"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Descripción</label>
                <Input
                  value={editingGroup.descripcion || ''}
                  onChange={(e) =>
                    setEditingGroup({ ...editingGroup, descripcion: e.target.value })
                  }
                  placeholder="Ej: Clase funcional de alta intensidad"
                />
              </div>
              <div>
                <label className="text-sm font-medium">Coach</label>
                <Select
                  value={editingGroup.coach_id || 'none'}
                  onValueChange={(value) =>
                    setEditingGroup({ ...editingGroup, coach_id: value === 'none' ? null : value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Seleccionar coach" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin asignar</SelectItem>
                    {coaches.map((coach) => (
                      <SelectItem key={coach.id} value={coach.id}>
                        {coach.nombre}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex gap-2 justify-end">
                <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button variant="gym" onClick={handleSaveGroup}>
                  Guardar
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Members dialog */}
      <Dialog open={isMemberDialogOpen} onOpenChange={setIsMemberDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Gestionar alumnos del grupo</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            {/* Current members */}
            <div>
              <h4 className="font-medium mb-2">Alumnos actuales ({groupMembers.length})</h4>
              {groupMembers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No hay alumnos en este grupo</p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {groupMembers.map((alumno) => (
                    <div
                      key={alumno.id}
                      className="flex items-center justify-between p-2 bg-secondary/50 rounded-lg"
                    >
                      <div>
                        <p className="font-medium text-sm">{alumno.nombre}</p>
                        <p className="text-xs text-muted-foreground">{alumno.email}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveMember(alumno.id)}
                      >
                        <X className="w-4 h-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Available alumnos */}
            <div>
              <h4 className="font-medium mb-2">Agregar alumnos</h4>
              {availableAlumnos.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No hay más alumnos disponibles
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {availableAlumnos.map((alumno) => (
                    <div
                      key={alumno.id}
                      className="flex items-center justify-between p-2 border border-border rounded-lg"
                    >
                      <div>
                        <p className="font-medium text-sm">{alumno.nombre}</p>
                        <p className="text-xs text-muted-foreground">{alumno.email}</p>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleAddMember(alumno.id)}
                      >
                        <UserPlus className="w-4 h-4 text-primary" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
