import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { ApiError } from '../api/client';
import { createNote, getNote, listNotes } from '../api/notes';
import { Button } from '../components/Button';
import { NoteEditor } from '../components/NoteEditor';
import { NotesSidebar } from '../components/NotesSidebar';
import { useAuth } from '../hooks/useAuth';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { useLiveNotes } from '../hooks/useLiveNotes';
import type { Note } from '../types/note';
import { errorMessage } from '../utils/errorMessage';
import { createNoteDrafts, keepLeftOver, onLeftOver, takeLeftOver, UNTITLED, type SaveStatus } from '../utils/noteDrafts';
import styles from './NotesPage.module.css';

const LIST_REFRESH_MS = 3000;

// what came back for the open note. it is always loaded fresh, the copy in the list can be old
interface OpenedNote {
  id: number;
  note?: Note;
  missing?: boolean;
  error?: string;
}

// the main screen: notes list on the left, the open note on the right.
// on phones only one of the two shows at a time
export function NotesPage() {
  const { noteId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const userId = user?.id ?? 0;
  const parsedId = Number(noteId);
  const selectedId = noteId && Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;

  const [notes, setNotes] = useState<Note[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim(), 300);

  const [opened, setOpened] = useState<OpenedNote | null>(null);
  const [openKey, setOpenKey] = useState(0);
  // goes up when another tab changed the open note, so the editor starts again with that text
  const [liveKey, setLiveKey] = useState(0);
  const [newId, setNewId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [statuses, setStatuses] = useState<Record<number, SaveStatus>>({});
  const [drafts] = useState(() => {
    // autosave can save every second, and each list refresh asks for every loaded page.
    // so after a save the list is asked for at most once every few seconds
    let refreshTimer: number | undefined;
    function refreshSoon(): void {
      if (refreshTimer !== undefined) return;
      refreshTimer = window.setTimeout(() => {
        refreshTimer = undefined;
        refreshList();
      }, LIST_REFRESH_MS);
    }
    return createNoteDrafts({
      onStatus: (id, status) => setStatuses((all) => ({ ...all, [id]: status })),
      onSaved: (saved) => {
        setOpened((open) => (open?.id === saved.id ? { id: saved.id, note: saved } : open));
        // show the saved text in the list right away, and ask the server for the full list less often
        setNotes((list) => list.map((note) => (note.id === saved.id ? saved : note)));
        refreshSoon();
      },
    });
  });
  const selectedRef = useRef(selectedId);

  // asks for the list again. this also drops a list request that is still on its way,
  // so an old answer can't overwrite a change
  function refreshList(): void {
    setReloadKey((key) => key + 1);
  }


  useEffect(() => {
    let active = true;
    listNotes(query, pages).then(
      (list) => {
        if (!active) return;
        setNotes(list.notes);
        setTotal(list.total);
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
  }, [query, pages, reloadKey]);

  useEffect(() => {
    selectedRef.current = selectedId;
    if (selectedId === null) return;
    let active = true;
    // if this note still has unsaved text, save that first. if it can't be saved, show that text
    drafts
      .finish(selectedId)
      .then((unsaved) => unsaved ?? getNote(selectedId))
      .then(
        (note) => active && setOpened({ id: selectedId, note }),
        (err: unknown) => {
          if (!active) return;
          const missing = err instanceof ApiError && err.status === 404;
          setOpened({ id: selectedId, missing, error: errorMessage(err) });
        }
      );
    return () => {
      active = false;
      // leaving the note saves what is left right away
      void drafts.finish(selectedId);
      setOpened((open) => (open?.id === selectedId ? null : open));
    };
  }, [selectedId, openKey, drafts]);

  // a change from another tab: refresh the list, and show the new text if this tab has no unsaved edits.
  // with unsaved edits the next save gets a conflict instead, and the user picks which text to keep
  useLiveNotes({
    onSaved: (note) => {
      refreshList();
      if (note.id !== selectedRef.current || drafts.isUnsaved(note.id)) return;
      setOpened({ id: note.id, note });
      setLiveKey((key) => key + 1);
    },
    onDeleted: (id) => {
      setNotes((list) => list.filter((note) => note.id !== id));
      refreshList();
      if (id !== selectedRef.current || drafts.isUnsaved(id)) return;
      setOpened({ id, missing: true });
    },
  });

  // if this page closed with text that couldn't be saved (the login ran out, or another tab
  // logged out), it comes back here after logging in again and gets saved
  useEffect(() => {
    const restore = () => takeLeftOver(userId).forEach(drafts.change);
    restore();
    // the page that closed before this one may still be saving, its left over text can come later
    const stopListening = onLeftOver(restore);
    return () => {
      stopListening();
      void drafts.finishAll().then(() => keepLeftOver(userId, drafts.unsavedNotes()));
    };
  }, [userId, drafts]);

  // closing the tab with unsaved changes asks first
  useEffect(() => {
    function warn(event: BeforeUnloadEvent): void {
      if (drafts.hasUnsaved()) event.preventDefault();
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [drafts]);

  const current = opened?.id === selectedId ? opened : null;
  // notes that failed to save after the user moved on to another one
  const failedElsewhere = Object.entries(statuses).some(
    ([id, status]) => status === 'error' && Number(id) !== selectedId
  );
  // a conflict can't be fixed with retry, the user has to open the note and choose
  const conflictElsewhere = Object.entries(statuses).some(
    ([id, status]) => status === 'conflict' && Number(id) !== selectedId
  );

  function handleSearch(value: string): void {
    setSearch(value);
    setPages(1);
  }

  function handleCreate(): void {
    setCreating(true);
    setCreateError(null);
    createNote({ title: UNTITLED, content: '' })
      .then((note) => {
        handleSearch('');
        refreshList();
        setOpened({ id: note.id, note });
        setNewId(note.id);
        navigate(`/notes/${note.id}`);
      })
      .catch((err: unknown) => setCreateError(`Couldn't create a note. ${errorMessage(err)}`))
      .finally(() => setCreating(false));
  }

  function handleDelete(id: number): Promise<void> {
    return drafts.remove(id).then(() => {
      setNotes((list) => list.filter((note) => note.id !== id));
      refreshList();
      // the user may have opened another note in the meantime
      if (selectedRef.current === id) navigate('/', { replace: true });
    });
  }

  function retryList(): void {
    setLoadError(null);
    setLoading(true);
    refreshList();
  }

  return (
    <div className={styles.layout} data-view={selectedId === null ? 'list' : 'note'}>
      <NotesSidebar
        notes={notes}
        hasMore={notes.length < total}
        loading={loading}
        loadError={loadError}
        selectedId={selectedId}
        search={search}
        creating={creating}
        loggingOut={loggingOut}
        createError={createError}
        saveFailed={failedElsewhere}
        saveConflict={conflictElsewhere}
        onSearchChange={handleSearch}
        onCreate={handleCreate}
        onRetry={retryList}
        onShowMore={() => setPages((count) => count + 1)}
        onSaveAll={drafts.finishAll}
        onLoggingOut={setLoggingOut}
      />

      {/* no typing while logging out, that text could not be saved anymore */}
      <main className={styles.main} inert={loggingOut}>
        {current?.note ? (
          <NoteEditor
            key={`${current.id}-${openKey}-${liveKey}`}
            note={current.note}
            status={statuses[current.id] ?? 'saved'}
            saveProblem={drafts.problemFor(current.id)}
            isNew={current.id === newId}
            onChange={drafts.change}
            onRetry={() => void drafts.finish(current.id)}
            onKeepMine={() => void drafts.keepMine(current.id)}
            onReload={() => {
              drafts.discard(current.id);
              setOpenKey((key) => key + 1);
            }}
            onDelete={() => handleDelete(current.id)}
            onBack={() => navigate('/')}
          />
        ) : current?.missing ? (
          <div className={styles.empty}>
            <h2>This note isn't here</h2>
            <p>It may have been deleted.</p>
            <Button variant="secondary" onClick={() => navigate('/')}>
              Back to notes
            </Button>
          </div>
        ) : current ? (
          <div className={styles.empty}>
            <h2>Couldn't open this note</h2>
            <p>{current.error}</p>
            <Button onClick={() => setOpenKey((key) => key + 1)}>Try again</Button>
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
