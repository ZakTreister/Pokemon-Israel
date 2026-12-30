import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAppSelector } from '../../hooks/redux';

export default function StaffRoute() {
  const { pathname } = useLocation();
  const { isAuthenticated, isLoading, user } = useAppSelector((state) => state.auth);

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-[300px]">טוען...</div>;
  }

  if (isAuthenticated && user?.role === 'content_editor') {
    const allowed = /^\/manage\/?$|^\/manage\/(?:updates|gallery|events|content-pages|texts|analytics)\/?$|^\/manage\/events\/[a-f0-9]{24}\/?$|^\/manage\/content-pages\/(?:new|[a-f0-9]{24})\/?$|^\/manage\/texts\/(?:all-stars|rankings)\/?$/i.test(pathname);
    return allowed ? <Outlet /> : <Navigate to="/manage" replace />;
  }
  if (!isAuthenticated || (user?.role !== 'admin' && user?.role !== 'judge')) {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
