import { useAuth } from '../hooks/useAuth';
import { AuthLayout } from './AuthLayout';
import { Button } from './Button';

// shown when we couldn't ask the backend who is logged in, instead of guessing
export function ServerUnreachable() {
  const { retry } = useAuth();

  return (
    <AuthLayout title="Can't reach the server" subtitle="Check your connection, then try again.">
      <Button onClick={retry}>Try again</Button>
    </AuthLayout>
  );
}
