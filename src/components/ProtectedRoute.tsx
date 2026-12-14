import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

type UserRole = 'admin' | 'responsible';

type ProtectedRouteProps = {
  allowedRoles?: UserRole[];
};

export function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, role, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-dvh grid place-items-center bg-cream">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-forest border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    const adminOnly = allowedRoles?.length === 1 && allowedRoles[0] === 'admin';
    return <Navigate to={adminOnly ? '/login?admin' : '/login'} replace />;
  }

  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    if (role === 'admin') {
      return <Navigate to="/admin" replace />;
    }

    if (role === 'responsible') {
      return <Navigate to="/dashboard" replace />;
    }

    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
