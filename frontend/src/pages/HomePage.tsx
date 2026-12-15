import { useState } from 'react';
import { Button } from '../components/Button';
import { Logo } from '../components/Logo';
import { useAuth } from '../hooks/useAuth';
import styles from './HomePage.module.css';

// placeholder until the notes dashboard is built
export function HomePage() {
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout(): Promise<void> {
    setLoggingOut(true);
    try {
      await logout();
    } catch {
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
        <h1 className={styles.title}>Hi, {user?.name}</h1>
        <p className={styles.text}>Your notes will show up here.</p>
      </main>
    </div>
  );
}
