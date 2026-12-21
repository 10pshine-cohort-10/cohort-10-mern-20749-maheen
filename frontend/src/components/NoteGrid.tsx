import { Link } from 'react-router';
import type { Note } from '../types/note';
import { formatNoteDate, notePreview } from '../utils/noteText';
import { Button } from './Button';
import styles from './NoteGrid.module.css';

interface NoteGridProps {
  notes: Note[];
  total: number;
  creating: boolean;
  onCreate: () => void;
}

// every few cards get a different look, so the wall of notes is easier to scan
const looks = [styles.plain, styles.dark, styles.plain, styles.lilac, styles.plain, styles.lime];

// the home screen on bigger screens: all notes as cards of different heights
export function NoteGrid({ notes, total, creating, onCreate }: NoteGridProps) {
  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Your notes</h2>
          <p className={styles.count}>
            {total} {total === 1 ? 'note' : 'notes'}, newest first
          </p>
        </div>
        <Button onClick={onCreate} loading={creating}>
          New note
        </Button>
      </header>

      <ul className={styles.grid}>
        {notes.map((note, index) => {
          const preview = notePreview(note.content);
          return (
            <li key={note.id} className={styles.item}>
              <Link to={`/notes/${note.id}`} className={`${styles.card} ${looks[index % looks.length]}`}>
                <span className={styles.cardTitle}>{note.title}</span>
                {preview && <span className={styles.preview}>{preview}</span>}
                <span className={styles.date}>{formatNoteDate(note.updatedAt)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
