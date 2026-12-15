import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { NoteStack } from './NoteStack';
import styles from './AuthLayout.module.css';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}

// shared frame for login, signup and the password pages
export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.page}>
      <aside className={styles.showcase}>
        <NoteStack />
        <p className={styles.tagline}>Everything you write, in one calm place.</p>
      </aside>

      <main className={styles.panel}>
        <div className={styles.inner}>
          <Logo />
          <div className={styles.heading}>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.subtitle}>{subtitle}</p>
          </div>
          {children}
          {footer && <div className={styles.footer}>{footer}</div>}
        </div>
      </main>
    </div>
  );
}
