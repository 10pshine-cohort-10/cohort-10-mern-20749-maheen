import { useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import type { Note } from '../types/note';
import { errorMessage } from '../utils/errorMessage';
import { formatNoteDate, notePreview } from '../utils/noteText';
import { Icon } from './Icon';
import { Logo } from './Logo';
import styles from './NotesSidebar.module.css';

interface NotesSidebarProps {
  notes: Note[];
  loading: boolean;
  loadError: string | null;
  selectedId: number | null;
  search: string;
  creating: boolean;
  onSearchChange: (value: string) => void;
  onCreate: () => void;
  onRetry: () => void;
}

export function NotesSidebar({
  notes,
  loading,
  loadError,
  selectedId,
  search,
  creating,
  onSearchChange,
  onCreate,
  onRetry,
}: NotesSidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <div className={styles.top}>
        <Logo />
        <button
          type="button"
          className={styles.new}
          onClick={onCreate}
          disabled={creating}
          aria-label="New note"
          title="New note"
        >
          <Icon name="plus" size={20} />
        </button>
      </div>

      <label className={styles.search}>
        <Icon name="search" size={16} />
        <input
          type="search"
          value={search}
          placeholder="Search"
          aria-label="Search notes"
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </label>

      <div className={styles.list}>
        {loadError ? (
          <div className={styles.message}>
            <p>{loadError}</p>
            <button type="button" className={styles.link} onClick={onRetry}>
              Try again
            </button>
          </div>
        ) : loading ? (
          <p className={styles.message}>Loading notes…</p>
        ) : notes.length === 0 ? (
          <p className={styles.message}>{search.trim() ? `No notes match “${search.trim()}”.` : 'No notes yet.'}</p>
        ) : (
          <ul className={styles.items}>
            {notes.map((note) => (
              <li key={note.id}>
                <NoteRow note={note} selected={note.id === selectedId} />
              </li>
            ))}
          </ul>
        )}
      </div>

      <AccountFooter />
    </aside>
  );
}

function NoteRow({ note, selected }: { note: Note; selected: boolean }) {
  const preview = notePreview(note.content);

  return (
    <Link
      to={`/notes/${note.id}`}
      className={`${styles.row} ${selected ? styles.selected : ''}`}
      aria-current={selected ? 'page' : undefined}
    >
      <span className={styles.rowTitle}>{note.title}</span>
      <span className={styles.rowMeta}>
        <span className={styles.rowDate}>{formatNoteDate(note.updatedAt)}</span>
        <span className={styles.rowPreview}>{preview || 'No additional text'}</span>
      </span>
    </Link>
  );
}

function AccountFooter() {
  const { user, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleLogout(): void {
    setLoggingOut(true);
    setError(null);
    logout().catch((err: unknown) => {
      // still logged in, so stay and say why
      setError(`Couldn't log out. ${errorMessage(err)}`);
      setLoggingOut(false);
    });
  }

  return (
    <footer className={styles.footer}>
      {error && (
        <p className={styles.footerError} role="alert">
          {error}
        </p>
      )}
      <div className={styles.account}>
        <span className={styles.avatar} aria-hidden="true">
          {user?.name.charAt(0).toUpperCase()}
        </span>
        <span className={styles.who}>
          <span className={styles.name}>{user?.name}</span>
          <span className={styles.email}>{user?.email}</span>
        </span>
        <button
          type="button"
          className={styles.logout}
          onClick={handleLogout}
          disabled={loggingOut}
          aria-label="Log out"
          title="Log out"
        >
          <Icon name="logout" />
        </button>
      </div>
    </footer>
  );
}
