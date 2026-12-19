import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { updateNote } from '../api/notes';
import type { Note } from '../types/note';
import { formatNoteDate } from '../utils/noteText';
import { Icon } from './Icon';
import { RichTextEditor } from './RichTextEditor';
import styles from './NoteEditor.module.css';

interface NoteEditorProps {
  note: Note;
  // true right after "new note", so the title is ready to type over
  isNew: boolean;
  onSaved: (note: Note) => void;
  onDelete: () => Promise<void>;
  onBack: () => void;
}

type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

const SAVE_DELAY_MS = 800;
export const UNTITLED = 'Untitled';

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Editing…',
  saving: 'Saving…',
  error: "Couldn't save",
};

// the page gives this a key of note.id, so opening another note starts a fresh editor
export function NoteEditor({ note, isNew, onSaved, onDelete, onBack }: NoteEditorProps) {
  const [title, setTitle] = useState(note.title);
  const [status, setStatus] = useState<SaveStatus>('saved');
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  // the latest text, kept in refs so a save that is already waiting sends what is on screen now
  const draft = useRef({ title: note.title, content: note.content });
  const dirty = useRef(false);
  const saving = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const onSavedRef = useRef(onSaved);

  useEffect(() => {
    onSavedRef.current = onSaved;
  }, [onSaved]);

  // saves at most one request at a time. edits made while a save is running get their own save after it
  const save = useRef(() => {
    window.clearTimeout(timer.current);
    if (!dirty.current || saving.current) return;
    dirty.current = false;
    saving.current = true;
    setStatus('saving');
    const body = { title: draft.current.title.trim() || UNTITLED, content: draft.current.content };
    let failed = false;
    updateNote(note.id, body)
      .then((saved) => {
        onSavedRef.current(saved);
        setStatus(dirty.current ? 'unsaved' : 'saved');
      })
      .catch(() => {
        // keep the changes and let the user retry, instead of retrying forever on our own
        failed = true;
        dirty.current = true;
        setStatus('error');
      })
      .finally(() => {
        saving.current = false;
        if (dirty.current && !failed) schedule.current();
      });
  });

  const schedule = useRef(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => save.current(), SAVE_DELAY_MS);
  });

  function changed(): void {
    dirty.current = true;
    setStatus('unsaved');
    schedule.current();
  }

  // leaving the note (another note, back, logout) saves what is left right away
  useEffect(() => {
    const flush = save.current;
    return () => flush();
  }, []);

  // closing the tab with unsaved changes asks first
  useEffect(() => {
    function warn(event: BeforeUnloadEvent): void {
      if (dirty.current || saving.current) event.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  useEffect(() => {
    if (isNew) titleRef.current?.select();
  }, [isNew]);

  function handleTitleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    // enter in the title jumps to the note, like in apple notes
    if (event.key === 'Enter') {
      event.preventDefault();
      bodyRef.current?.focus();
    }
  }

  function handleDelete(): void {
    setDeleting(true);
    setDeleteError(null);
    // nothing to save for a note that is going away
    window.clearTimeout(timer.current);
    dirty.current = false;
    onDelete().catch(() => {
      setDeleting(false);
      setDeleteError("Couldn't delete the note. Try again.");
    });
  }

  return (
    <article className={styles.editor}>
      <header className={styles.bar}>
        <button type="button" className={styles.back} onClick={onBack} aria-label="Back to notes">
          <Icon name="back" size={20} />
          Notes
        </button>

        <div className={styles.actions}>
          {status === 'error' ? (
            <button type="button" className={styles.retry} onClick={() => save.current()}>
              Couldn't save. Retry
            </button>
          ) : (
            <span className={styles.status} aria-live="polite">
              {statusText[status]}
            </span>
          )}

          {confirming ? (
            <div className={styles.confirm}>
              <span>Delete this note?</span>
              <button type="button" className={styles.cancel} onClick={() => setConfirming(false)} disabled={deleting}>
                Cancel
              </button>
              <button type="button" className={styles.danger} onClick={handleDelete} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          ) : (
            <button type="button" className={styles.icon} onClick={() => setConfirming(true)} aria-label="Delete note" title="Delete note">
              <Icon name="trash" />
            </button>
          )}
        </div>
      </header>

      <div className={styles.page}>
        {deleteError && (
          <p className={styles.error} role="alert">
            {deleteError}
          </p>
        )}
        <p className={styles.date}>Edited {formatNoteDate(note.updatedAt)}</p>
        <input
          ref={titleRef}
          className={styles.title}
          value={title}
          maxLength={200}
          placeholder={UNTITLED}
          aria-label="Title"
          autoFocus={isNew}
          onChange={(event) => {
            setTitle(event.target.value);
            draft.current.title = event.target.value;
            changed();
          }}
          onKeyDown={handleTitleKeyDown}
        />
        <RichTextEditor
          initialHtml={note.content}
          editableRef={bodyRef}
          onChange={(html) => {
            draft.current.content = html;
            changed();
          }}
        />
      </div>
    </article>
  );
}
