import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useAuth } from '../hooks/useAuth';
import type { Note } from '../types/note';
import { errorMessage } from '../utils/errorMessage';
import { noteColor } from '../utils/noteColor';
import { formatNoteDate, notePreview } from '../utils/noteText';
import { transitionClick } from '../utils/viewTransition';
import { Icon } from './Icon';
import { Logo } from './Logo';
import styles from './NotesSidebar.module.css';

interface NotesSidebarProps {
  notes: Note[];
  total: number;
  hasMore: boolean;
  loading: boolean;
  loadError: string | null;
  selectedId: number | null;
  search: string;
  creating: boolean;
  loggingOut: boolean;
  createError: string | null;
  // a note that isn't open anymore couldn't be saved
  saveFailed: boolean;
  // a note that isn't open anymore was changed in another tab before it could be saved
  saveConflict?: boolean;
  onSearchChange: (value: string) => void;
  onCreate: () => void;
  onRetry: () => void;
  onShowMore: () => void;
  // gives back false if something couldn't be saved
  onSaveAll: () => Promise<boolean>;
  onLoggingOut: (value: boolean) => void;
  // hides the sidebar on bigger screens
  onHide?: () => void;
  // true while a note is open in the popup, so the list can't be reached behind it
  inert?: boolean;
}

export function NotesSidebar({
  notes,
  total,
  hasMore,
  loading,
  loadError,
  selectedId,
  search,
  creating,
  loggingOut,
  createError,
  saveFailed,
  saveConflict = false,
  onSearchChange,
  onCreate,
  onRetry,
  onShowMore,
  onSaveAll,
  onLoggingOut,
  onHide,
  inert = false,
}: NotesSidebarProps) {
  return (
    <aside className={styles.sidebar} inert={inert}>
      <div className={styles.top}>
        <Logo />
        {onHide && (
          <button type="button" className={styles.toggle} onClick={onHide} aria-label="Hide sidebar" title="Hide sidebar">
            <Icon name="sidebar" size={20} />
          </button>
        )}
      </div>

      <div className={styles.heading}>
        <div>
          <h1 className={styles.title}>{search.trim() ? 'Results' : 'All notes'}</h1>
          <p className={styles.count}>
            {loading ? '\u00a0' : `${total} ${total === 1 ? 'note' : 'notes'}`}
          </p>
        </div>
        <button
          type="button"
          className={styles.new}
          onClick={onCreate}
          disabled={creating || loggingOut}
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

      {createError && (
        <p className={styles.notice} role="alert">
          {createError}
        </p>
      )}
      {saveConflict && (
        <p className={styles.notice} role="alert">
          A note was changed in another tab before your edit was saved. Open it to choose which one to keep.
        </p>
      )}
      {saveFailed && (
        <p className={styles.notice} role="alert">
          Some changes couldn't be saved.{' '}
          <button type="button" className={styles.link} onClick={() => void onSaveAll()}>
            Retry
          </button>
        </p>
      )}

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
          <>
            <ul className={styles.items}>
              {notes.map((note, index) => (
                <li key={note.id}>
                  <NoteRow note={note} number={index + 1} selected={note.id === selectedId} />
                </li>
              ))}
            </ul>
            {hasMore && (
              <button type="button" className={styles.more} onClick={onShowMore}>
                Show older notes
              </button>
            )}
          </>
        )}
      </div>

      <AccountFooter loggingOut={loggingOut} onSaveAll={onSaveAll} onLoggingOut={onLoggingOut} />
    </aside>
  );
}

function NoteRow({ note, number, selected }: { note: Note; number: number; selected: boolean }) {
  const preview = notePreview(note.content);
  const navigate = useNavigate();

  return (
    <Link
      to={`/notes/${note.id}`}
      onClick={(event) => transitionClick(event, () => navigate(`/notes/${note.id}`))}
      className={`${styles.row} ${selected ? styles.selected : ''}`}
      aria-current={selected ? 'page' : undefined}
    >
      <span className={styles.rowNumber} aria-hidden="true">
        {String(number).padStart(2, '0')}
      </span>
      <span className={styles.rowTitle}>
        {note.title}
        {note.starred && <span className={`${styles.dot} ${styles[noteColor(note)]}`} aria-label="Starred" />}
      </span>
      <span className={styles.rowMeta}>
        <span className={styles.rowDate}>{formatNoteDate(note.updatedAt)}</span>
        <span className={styles.rowPreview}>{preview || 'No additional text'}</span>
      </span>
    </Link>
  );
}

type AccountFooterProps = Pick<NotesSidebarProps, 'loggingOut' | 'onSaveAll' | 'onLoggingOut'>;

function AccountFooter({ loggingOut, onSaveAll, onLoggingOut }: AccountFooterProps) {
  const { user, logout } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);

  function leave(): void {
    onLoggingOut(true);
    setUnsaved(false);
    logout().catch((err: unknown) => {
      // still logged in, so stay and say why
      setError(`Couldn't log out. ${errorMessage(err)}`);
      onLoggingOut(false);
    });
  }

  // notes can only be saved while logged in, so save what is left first
  function handleLogout(): void {
    onLoggingOut(true);
    setError(null);
    setUnsaved(false);
    void onSaveAll().then((allSaved) => {
      if (allSaved) {
        leave();
      } else {
        setUnsaved(true);
        onLoggingOut(false);
      }
    });
  }

  return (
    <footer className={styles.footer}>
      {error && (
        <p className={styles.footerError} role="alert">
          {error}
        </p>
      )}
      {unsaved && (
        <p className={styles.footerError} role="alert">
          Your last changes aren't saved yet.{' '}
          <button type="button" className={styles.link} onClick={leave}>
            Log out anyway
          </button>
        </p>
      )}
      <div className={styles.account}>
        <span className={styles.avatar} aria-hidden="true">
          {user?.name.charAt(0).toUpperCase()}
        </span>
        <Link to="/profile" className={styles.who} title="Your profile">
          <span className={styles.name}>{user?.name}</span>
          <span className={styles.email}>{user?.email}</span>
        </Link>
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
