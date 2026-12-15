import { Navigate, Outlet } from 'react-router-dom';
import { useAppSelector } from '../../hooks/redux';

export default function ProtectedRoute() {
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);

  // If still loading auth state, show nothing or a loader
  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[300px]">טוען...</div>;
  }

  // If not authenticated, redirect to login
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (user?.role === 'content_editor') return <Navigate to="/manage" replace />;

  // If authenticated, render children
  return <Outlet />;
}