import type { ReactNode } from 'react';
import { Navigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import { FullPageLoader } from './FullPageLoader';

interface GuestOnlyProps {
  children: ReactNode;
}

// login and signup make no sense when you're already logged in, so send those users home
export function GuestOnly({ children }: GuestOnlyProps) {
  const { user, checking } = useAuth();

  if (checking) return <FullPageLoader />;
  if (user) return <Navigate to="/" replace />;
  return children;
}
