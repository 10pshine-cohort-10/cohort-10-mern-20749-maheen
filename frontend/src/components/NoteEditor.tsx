import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { Note } from '../types/note';
import { UNTITLED, type SaveStatus } from '../utils/noteDrafts';
import { downloadText, fileName, noteToMarkdown, noteToText } from '../utils/exportNote';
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
  onClose: () => void;
  starred: boolean;
  onStar: () => void;
}

const statusText: Record<SaveStatus, string> = {
  saved: 'Saved',
  unsaved: 'Editing…',
  saving: 'Saving…',
  error: "Couldn't save",
  conflict: 'Changed somewhere else',
};

// the page gives this a key of note.id, so opening another note starts a fresh editor
export function NoteEditor({
  note,
  status,
  saveProblem,
  isNew,
  onChange,
  onRetry,
  onKeepMine,
  onReload,
  onDelete,
  onClose,
  starred,
  onStar,
}: NoteEditorProps) {
  const [title, setTitle] = useState(note.title);
  const [confirming, setConfirming] = useState(false);
  const [exporting, setExporting] = useState(false);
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

  // the export menu closes on a click outside it or on escape
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!exporting) return;
    function close(event: MouseEvent | globalThis.KeyboardEvent): void {
      if (event instanceof MouseEvent && menuRef.current?.contains(event.target as Node)) return;
      if (!(event instanceof MouseEvent) && event.key !== 'Escape') return;
      setExporting(false);
    }
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [exporting]);

  // uses what is on screen, so unsaved changes are in the file too
  function exportAs(kind: 'md' | 'txt' | 'pdf'): void {
    setExporting(false);
    const current = { title: text.current.title.trim() || UNTITLED, content: text.current.content };
    if (kind === 'md') downloadText(fileName(current.title, 'md'), noteToMarkdown(current), 'text/markdown');
    if (kind === 'txt') downloadText(fileName(current.title, 'txt'), noteToText(current), 'text/plain');
    if (kind === 'pdf') saveAsPdf(current.title);
  }

  // the browser makes the pdf from the page. the styles hide everything but the note, and the
  // page title becomes the file name, so it is set to the note title while the window is open
  function saveAsPdf(noteTitle: string): void {
    const pageTitle = document.title;
    document.title = fileName(noteTitle, 'pdf').replace(/\.pdf$/, '');
    window.addEventListener('afterprint', () => (document.title = pageTitle), { once: true });
    window.print();
  }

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
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close note" title="Close (Esc)">
          <Icon name="close" size={20} />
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

          <button
            type="button"
            className={styles.plain}
            onClick={onStar}
            aria-pressed={starred}
            aria-label={starred ? 'Unstar note' : 'Star note'}
            title={starred ? 'Unstar' : 'Star'}
          >
            <Icon name="star" filled={starred} />
          </button>

          <div className={styles.menuWrap} ref={menuRef}>
            <button
              type="button"
              className={styles.plain}
              onClick={() => setExporting((open) => !open)}
              aria-label="Export note"
              aria-expanded={exporting}
              title="Export note"
            >
              <Icon name="download" />
            </button>
            {exporting && (
              <div className={styles.menu} role="menu">
                <button type="button" role="menuitem" onClick={() => exportAs('md')}>
                  Markdown (.md)
                </button>
                <button type="button" role="menuitem" onClick={() => exportAs('txt')}>
                  Plain text (.txt)
                </button>
                <button type="button" role="menuitem" onClick={() => exportAs('pdf')}>
                  PDF (.pdf)
                </button>
              </div>
            )}
          </div>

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
