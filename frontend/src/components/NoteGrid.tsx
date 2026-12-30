import { Link, useNavigate } from 'react-router';
import type { Note } from '../types/note';
import { noteColor, transitionName } from '../utils/noteColor';
import { formatNoteDate, notePreview } from '../utils/noteText';
import { transitionClick } from '../utils/viewTransition';
import { Button } from './Button';
import { Icon } from './Icon';
import styles from './NoteGrid.module.css';

interface NoteGridProps {
  notes: Note[];
  total: number;
  // the open note. its tile has become the popup, so it gives up its transition name
  openId: number | null;
  creating: boolean;
  onCreate: () => void;
  onStar: (note: Note) => void;
}

// the home screen on bigger screens: every note is a round tile
export function NoteGrid({ notes, total, openId, creating, onCreate, onStar }: NoteGridProps) {
  const navigate = useNavigate();

  return (
    <div className={styles.wrap}>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Your notes</h2>
          <p className={styles.count}>
            {total} {total === 1 ? 'note' : 'notes'}, star one to give it a color
          </p>
        </div>
        <Button onClick={onCreate} loading={creating}>
          New note
        </Button>
      </header>

      <ul className={styles.grid}>
        {notes.map((note) => {
          const preview = notePreview(note.content);
          return (
            <li key={note.id} className={styles.item}>
              <Link
                to={`/notes/${note.id}`}
                onClick={(event) => transitionClick(event, () => navigate(`/notes/${note.id}`))}
                className={`${styles.card} ${styles[noteColor(note)]}`}
                style={note.id === openId ? undefined : transitionName(note.id)}
              >
                <span className={styles.cardTitle}>{note.title}</span>
                {preview && <span className={styles.preview}>{preview}</span>}
                <span className={styles.date}>{formatNoteDate(note.updatedAt)}</span>
              </Link>
              <button
                type="button"
                className={styles.star}
                onClick={() => onStar(note)}
                aria-pressed={note.starred}
                aria-label={note.starred ? `Unstar ${note.title}` : `Star ${note.title}`}
                title={note.starred ? 'Unstar' : 'Star'}
              >
                <Icon name="star" size={16} filled={note.starred} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
