import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Note } from '../types/note';
import { UNTITLED, type SaveStatus } from '../utils/noteDrafts';
import { formatNoteDate } from '../utils/noteText';
import { Icon } from './Icon';
import { RichTextEditor } from './RichTextEditor';
import styles from './NoteEditor.module.css';

interface NoteEditorProps {
  note: Note;
  status: SaveStatus;
  // the backend's reason when a save can't work as it is, like a note that is too long
  saveProblem?: string;
  // true right after "new note", so the title is ready to type over
  isNew: boolean;
  onChange: (note: Note) => void;
  onRetry: () => void;
  onKeepMine: () => void;
  onReload: () => void;
  onDelete: () => Promise<void>;
  onBack: () => void;
}

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Editing…',
  saving: 'Saving…',
  error: "Couldn't save",
  conflict: 'Changed somewhere else',
};

// the page gives this a key of note.id, so opening another note starts a fresh editor
export function NoteEditor({ note, status, saveProblem, isNew, onChange, onRetry, onKeepMine, onReload, onDelete, onBack }: NoteEditorProps) {
  const [title, setTitle] = useState(note.title);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  // the text on screen, in a ref because typing in the body doesn't need a render
  const text = useRef({ title: note.title, content: note.content });

  function changed(next: { title?: string; content?: string }): void {
    text.current = { ...text.current, ...next };
    onChange({ ...note, ...text.current });
  }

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
          {status === 'conflict' ? (
            <span className={styles.conflict} role="alert">
              Changed in another tab.{' '}
              <button type="button" className={styles.retry} onClick={onReload}>
                Load that
              </button>{' '}
              or{' '}
              <button type="button" className={styles.retry} onClick={onKeepMine}>
                keep mine
              </button>
            </span>
          ) : status === 'error' && saveProblem ? (
            <span className={styles.problem} role="alert">
              {saveProblem}. Change the note to save it.
            </span>
          ) : status === 'error' ? (
            <button type="button" className={styles.retry} onClick={onRetry}>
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

      {/* nothing can be typed while the note is being deleted */}
      <div className={styles.page} inert={deleting}>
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
            changed({ title: event.target.value });
          }}
          onKeyDown={handleTitleKeyDown}
        />
        <RichTextEditor
          initialHtml={note.content}
          editableRef={bodyRef}
          onChange={(html) => changed({ content: html })}
        />
      </div>
    </article>
  );
}
