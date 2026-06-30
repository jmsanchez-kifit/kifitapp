import { useAuth } from '@/contexts/AuthContext';
import { AlumnoDashboard } from '@/components/dashboard/AlumnoDashboard';
import { CoachDashboard } from '@/components/dashboard/CoachDashboard';
import { AdminDashboard } from '@/components/dashboard/AdminDashboard';

export default function Dashboard() {
  const { role } = useAuth();

  if (role === 'admin') return <AdminDashboard />;
  if (role === 'coach') return <CoachDashboard />;
  return <AlumnoDashboard />;
}
