import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { listNotes } from '../api/notes';
import { Alert } from '../components/Alert';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { TextField } from '../components/TextField';
import { useAuth } from '../hooks/useAuth';
import { errorMessage } from '../utils/errorMessage';
import { downloadText, noteToMarkdown } from '../utils/exportNote';
import { MIN_PASSWORD_LENGTH, newPasswordError } from '../utils/validation';
import styles from './ProfilePage.module.css';

const memberSince = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

export function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className={styles.page}>
      <main className={styles.inner}>
        <Link to="/" className={styles.back}>
          <Icon name="back" size={18} />
          Notes
        </Link>

        <header className={styles.header}>
          <span className={styles.avatar} aria-hidden="true">
            {user.name.charAt(0).toUpperCase()}
          </span>
          <div className={styles.who}>
            <h1 className={styles.title}>{user.name}</h1>
            <p className={styles.meta}>
              {user.email} · writing here since {memberSince.format(new Date(user.createdAt))}
            </p>
          </div>
        </header>

        <NameForm currentName={user.name} />
        <PasswordForm />
        <ExportAll />
      </main>
    </div>
  );
}

function NameForm({ currentName }: { currentName: string }) {
  const { updateName } = useAuth();
  const [name, setName] = useState(currentName);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setSaved(false);
    if (!name.trim()) {
      setError('Enter your name');
      return;
    }
    setError(null);
    setSaving(true);
    updateName(name.trim())
      .then(() => setSaved(true))
      .catch((err: unknown) => setError(errorMessage(err)))
      .finally(() => setSaving(false));
  }

  const unchanged = name.trim() === currentName;

  return (
    <section className={styles.card} aria-labelledby="name-title">
      <h2 id="name-title" className={styles.cardTitle}>
        Your name
      </h2>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {saved && <Alert tone="success">Name saved.</Alert>}
        <TextField
          label="Name"
          required
          autoComplete="name"
          maxLength={100}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setSaved(false);
          }}
          error={error}
        />
        <Button type="submit" className={styles.submit} loading={saving} disabled={unchanged}>
          Save name
        </Button>
      </form>
    </section>
  );
}

function PasswordForm() {
  const { changePassword } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [errors, setErrors] = useState<{ current?: string; next?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setFormError(null);
    setDone(false);
    const found = {
      current: current ? undefined : 'Enter your current password',
      next: newPasswordError(next) ?? (next === current ? 'Pick a password you are not using now' : undefined),
    };
    setErrors(found);
    if (found.current || found.next) return;

    setSaving(true);
    changePassword(current, next)
      .then(() => {
        setDone(true);
        setCurrent('');
        setNext('');
      })
      .catch((err: unknown) => setFormError(errorMessage(err)))
      .finally(() => setSaving(false));
  }

  return (
    <section className={styles.card} aria-labelledby="password-title">
      <h2 id="password-title" className={styles.cardTitle}>
        Password
      </h2>
      <p className={styles.cardText}>Changing it logs you out on your other devices. You stay logged in here.</p>
      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {formError && <Alert tone="error">{formError}</Alert>}
        {done && <Alert tone="success">Password changed. Other devices have been logged out.</Alert>}
        <TextField
          label="Current password"
          type="password"
          required
          autoComplete="current-password"
          value={current}
          onChange={(event) => setCurrent(event.target.value)}
          error={errors.current}
        />
        <TextField
          label="New password"
          type="password"
          required
          autoComplete="new-password"
          value={next}
          onChange={(event) => setNext(event.target.value)}
          error={errors.next}
          hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
        <Button type="submit" className={styles.submit} loading={saving}>
          Change password
        </Button>
      </form>
    </section>
  );
}

// every note in one markdown file, newest first. the list comes 100 notes per page
function ExportAll() {
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);

  function handleExport(): void {
    setWorking(true);
    setMessage(null);
    listNotes('', 1)
      .then((first) => (first.total > first.notes.length ? listNotes('', Math.ceil(first.total / 100)) : first))
      .then(({ notes }) => {
        if (notes.length === 0) {
          setMessage({ tone: 'error', text: 'You have no notes to download yet.' });
          return;
        }
        downloadText('my-notes.md', notes.map(noteToMarkdown).join('\n---\n\n'), 'text/markdown');
        setMessage({ tone: 'success', text: `Downloaded ${notes.length} ${notes.length === 1 ? 'note' : 'notes'}.` });
      })
      .catch((err: unknown) => setMessage({ tone: 'error', text: errorMessage(err) }))
      .finally(() => setWorking(false));
  }

  return (
    <section className={styles.card} aria-labelledby="export-title">
      <h2 id="export-title" className={styles.cardTitle}>
        Your notes
      </h2>
      <p className={styles.cardText}>Download every note as one Markdown file, for a backup or another app.</p>
      <div className={styles.form}>
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <Button variant="secondary" className={styles.submit} onClick={handleExport} loading={working}>
          Download all notes
        </Button>
      </div>
    </section>
  );
}
