import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { FullPageLoader } from './FullPageLoader';
import { ServerUnreachable } from './ServerUnreachable';

interface GuestOnlyProps {
  children: ReactNode;
}

// login and signup make no sense when you're already logged in, so send those users home
export function GuestOnly({ children }: GuestOnlyProps) {
  const { user, status } = useAuth();

  if (status === 'checking') return <FullPageLoader />;
  if (status === 'offline') return <ServerUnreachable />;
  if (user) return <Navigate to="/" replace />;
  return children;
}
