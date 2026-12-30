import { useState } from 'react';
import { Alert } from '../components/Alert';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../utils/errorMessage';
import styles from './HomePage.module.css';

// placeholder until the notes dashboard is built
export function HomePage() {
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string | null>(null);

  async function handleLogout(): Promise<void> {
    setLogoutError(null);
    setLoggingOut(true);
    try {
      await logout();
    } catch (err) {
      // still logged in, so stay here and say why
      setLogoutError(`Couldn't log out. ${errorMessage(err)}`);
      setLoggingOut(false);
    }
  }

  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <Logo />
        <Button variant="secondary" onClick={handleLogout} loading={loggingOut}>
          Log out
        </Button>
      </header>
      <main className={styles.main}>
        {logoutError && <Alert tone="error">{logoutError}</Alert>}
        <h1 className={styles.title}>Hi, {user?.name}</h1>
        <p className={styles.text}>Your notes will show up here.</p>
      </main>
    </div>
  );
}
