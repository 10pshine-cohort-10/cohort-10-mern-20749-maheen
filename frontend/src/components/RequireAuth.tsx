import { Fragment, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { FullPageLoader } from './FullPageLoader';
import { ServerUnreachable } from './ServerUnreachable';

interface RequireAuthProps {
  children: ReactNode;
}

// only shows the page to logged in users, everyone else goes to the login page
export function RequireAuth({ children }: RequireAuthProps) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'checking') return <FullPageLoader />;
  if (status === 'offline') return <ServerUnreachable />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  // a new key for another account starts the page over, so nobody sees the last user's notes
  return <Fragment key={user.id}>{children}</Fragment>;
}
