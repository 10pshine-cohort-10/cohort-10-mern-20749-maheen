import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { FullPageLoader } from './FullPageLoader';

interface RequireAuthProps {
  children: ReactNode;
}

// only shows the page to logged in users, everyone else goes to the login page
export function RequireAuth({ children }: RequireAuthProps) {
  const { user, checking } = useAuth();
  const location = useLocation();

  if (checking) return <FullPageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}
