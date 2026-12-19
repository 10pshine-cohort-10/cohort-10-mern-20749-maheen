import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { createNote, deleteNote, getNote, listNotes } from '../api/notes';
import { Button } from '../components/Button';
import { NoteEditor, UNTITLED } from '../components/NoteEditor';
import { NotesSidebar } from '../components/NotesSidebar';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import type { Note } from '../types/note';
import { errorMessage } from '../utils/errorMessage';
import styles from './NotesPage.module.css';

// the note that was opened from the address bar, for when it isn't in the list (for example while searching)
interface OpenedNote {
  id: number;
  note?: Note;
  error?: string;
}

// the main screen: notes list on the left, the open note on the right.
// on phones only one of the two shows at a time
export function NotesPage() {
  const { noteId } = useParams();
  const navigate = useNavigate();
  const parsedId = Number(noteId);
  const selectedId = noteId && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const [notes, setNotes] = useState<Note[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), 300);

  const [opened, setOpened] = useState<OpenedNote | null>(null);
  const [newId, setNewId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    listNotes(query).then(
      (list) => {
        if (!active) return;
        setNotes(list);
        setLoadError(null);
        setLoading(false);
      },
      (err: unknown) => {
        if (!active) return;
        setLoadError(errorMessage(err));
        setLoading(false);
      }
    );
    return () => {
      active = false;
    };
  }, [query, reloadKey]);

  // load the open note on its own too, so a link to a note works even if the list doesn't have it
  useEffect(() => {
    if (selectedId === null) return;
    let active = true;
    getNote(selectedId).then(
      (note) => active && setOpened({ id: selectedId, note }),
      (err: unknown) => active && setOpened({ id: selectedId, error: errorMessage(err) })
    );
    return () => {
      active = false;
    };
  }, [selectedId]);

  const fromList = notes.find((note) => note.id === selectedId);
  const fromUrl = opened?.id === selectedId ? opened : null;
  const current = fromList ?? fromUrl?.note ?? null;

  // a saved note moves to the top, the list is sorted by last edit
  const handleSaved = useCallback((saved: Note) => {
    setNotes((list) => [saved, ...list.filter((note) => note.id !== saved.id)]);
    setOpened((open) => (open?.id === saved.id ? { id: saved.id, note: saved } : open));
  }, []);

  function handleCreate(): void {
    setCreating(true);
    setCreateError(null);
    createNote({ title: UNTITLED, content: '' })
      .then((note) => {
        setSearch('');
        setNotes((list) => [note, ...list]);
        setOpened({ id: note.id, note });
        setNewId(note.id);
        navigate(`/notes/${note.id}`);
      })
      .catch((err: unknown) => setCreateError(`Couldn't create a note. ${errorMessage(err)}`))
      .finally(() => setCreating(false));
  }

  function handleDelete(id: number): Promise<void> {
    return deleteNote(id).then(() => {
      setNotes((list) => list.filter((note) => note.id !== id));
      navigate('/', { replace: true });
    });
  }

  function retryList(): void {
    setLoadError(null);
    setLoading(true);
    setReloadKey((key) => key + 1);
  }

  return (
    <div className={styles.layout} data-view={selectedId === null ? 'list' : 'note'}>
      <NotesSidebar
        notes={notes}
        loading={loading}
        loadError={loadError}
        selectedId={selectedId}
        search={search}
        creating={creating}
        onSearchChange={setSearch}
        onCreate={handleCreate}
        onRetry={retryList}
      />

      <main className={styles.main}>
        {createError && (
          <p className={styles.toast} role="alert">
            {createError}
          </p>
        )}

        {current ? (
          <NoteEditor
            key={current.id}
            note={current}
            isNew={current.id === newId}
            onSaved={handleSaved}
            onDelete={() => handleDelete(current.id)}
            onBack={() => navigate('/')}
          />
        ) : selectedId !== null && fromUrl?.error ? (
          <div className={styles.empty}>
            <h2>This note isn't here</h2>
            <p>It may have been deleted.</p>
            <Button variant="secondary" onClick={() => navigate('/')}>
              Back to notes
            </Button>
          </div>
        ) : selectedId !== null ? (
          <p className={styles.loading}>Opening note…</p>
        ) : (
          <div className={styles.empty}>
            <h2>{notes.length === 0 && !loading && !query ? 'Write your first note' : 'Pick a note to read'}</h2>
            <p>Or start a new one. Everything saves as you type.</p>
            <Button onClick={handleCreate} loading={creating}>
              New note
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
