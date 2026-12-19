import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { resetPassword } from '../api/auth';
import { Alert } from '../components/Alert';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { TextField } from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../utils/errorMessage';
import { MIN_PASSWORD_LENGTH, newPasswordError } from '../utils/validation';
import styles from './AuthForm.module.css';

// opened from the link in the reset email: /reset-password?token=...
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const { forgetUser } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setFormError(null);
    const errors = {
      password: newPasswordError(password) ?? undefined,
      confirm: confirm === password ? undefined : "The passwords don't match",
    };
    setFieldErrors(errors);
    if (errors.password || errors.confirm) return;

    setSubmitting(true);
    try {
      await resetPassword(token, password);
      // the backend ends every login on a reset and clears this browser's cookie itself,
      // so we only need to forget the user here, no second request
      forgetUser();
      setDone(true);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout title="This link is incomplete" subtitle="Open the link from your email again, or ask for a new one.">
        <Link to="/forgot-password">Send a new reset link</Link>
      </AuthLayout>
    );
  }

  if (done) {
    return (
      <AuthLayout title="Password updated" subtitle="You've been logged out everywhere. Log in with your new password.">
        <Link to="/login">Log in</Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Pick something you haven't used here before."
      footer={<Link to="/forgot-password">Need a new link?</Link>}
    >
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError && <Alert tone="error">{formError}</Alert>}
        <TextField
          label="New password"
          required
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
          autoFocus
        />
        <TextField
          label="Confirm new password"
          required
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          error={fieldErrors.confirm}
        />
        <Button type="submit" className={styles.submit} loading={submitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
