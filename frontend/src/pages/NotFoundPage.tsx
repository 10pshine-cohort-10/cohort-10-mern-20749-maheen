import { Link } from 'react-router';
import { AuthLayout } from '../components/AuthLayout';

export function NotFoundPage() {
  return (
    <AuthLayout title="Page not found" subtitle="The address may be mistyped, or the page has moved.">
      <Link to="/">Go to your notes</Link>
    </AuthLayout>
  );
}
