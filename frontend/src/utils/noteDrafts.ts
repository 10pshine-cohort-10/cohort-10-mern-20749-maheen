import { ApiError } from '../api/client';
import { deleteNote, updateNote } from '../api/notes';
import type { Note } from '../types/note';

// conflict: someone saved this note in another tab or device after this edit started
export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error' | 'conflict';

export const UNTITLED = 'Untitled';
const SAVE_DELAY_MS = 800;

interface Draft {
  note: Note; // the note with the text that is on screen
  dirty: boolean; // has changes that were not sent yet
  failed: boolean;
  force: boolean; // the user chose to save over the other change
  problem?: string; // why the backend refused it, when trying again won't help
  running: Promise<void> | null; // the save request that is on its way
  timer?: number;
}

interface NoteDraftsOptions {
  onStatus: (id: number, status: SaveStatus) => void;
  onSaved: (note: Note) => void;
}

export type NoteDrafts = ReturnType<typeof createNoteDrafts>;

// text that was still unsaved when the notes page closed, for example because the login ran out.
// kept per account, so it only comes back when the same user logs in again
const leftOver = new Map<number, Map<number, Note>>();
// a notes page that is already open again wants to hear about text that comes in late
const leftOverListeners = new Set<() => void>();

export function keepLeftOver(userId: number, notes: Note[]): void {
  if (notes.length === 0) return;
  // added to what is already kept, so two pages closing one after the other don't lose anything
  const kept = leftOver.get(userId) ?? new Map<number, Note>();
  notes.forEach((note) => kept.set(note.id, note));
  leftOver.set(userId, kept);
  leftOverListeners.forEach((listener) => listener());
}

export function takeLeftOver(userId: number): Note[] {
  const notes = [...(leftOver.get(userId)?.values() ?? [])];
  leftOver.delete(userId);
  return notes;
}

export function onLeftOver(listener: () => void): () => void {
  leftOverListeners.add(listener);
  return () => leftOverListeners.delete(listener);
}

// holds text that isn't saved yet and does the autosave. it lives in the notes page and not in the
// editor, so the text is still here if a save fails after the user opened another note
export function createNoteDrafts({ onStatus, onSaved }: NoteDraftsOptions) {
  const drafts = new Map<number, Draft>();
  const deleting = new Map<number, Promise<void>>();
  // the newest version we have saved for each note. the editor's copy can be older while a save runs
  const versions = new Map<number, number>();

  function schedule(id: number): void {
    const draft = drafts.get(id);
    if (!draft) return;
    window.clearTimeout(draft.timer);
    draft.timer = window.setTimeout(() => void save(id), SAVE_DELAY_MS);
  }

  function change(note: Note): void {
    const draft = drafts.get(note.id) ?? { note, dirty: true, failed: false, force: false, running: null };
    draft.note = note;
    draft.dirty = true;
    draft.failed = false;
    draft.problem = undefined;
    drafts.set(note.id, draft);
    versions.set(note.id, Math.max(versions.get(note.id) ?? 0, note.version));
    onStatus(note.id, 'unsaved');
    schedule(note.id);
  }

  // one request at a time per note, so an older save can't land after a newer one
  function save(id: number): Promise<void> {
    const draft = drafts.get(id);
    if (!draft || deleting.has(id)) return Promise.resolve();
    if (draft.running) return draft.running;

    window.clearTimeout(draft.timer);
    draft.dirty = false;
    draft.failed = false;
    onStatus(id, 'saving');
    const { title, content } = draft.note;
    const version = draft.force ? undefined : versions.get(id);

    draft.running = updateNote(id, { title: title.trim() || UNTITLED, content, version }).then(
      (saved) => {
        draft.running = null;
        draft.force = false;
        versions.set(id, saved.version);
        if (draft.dirty) {
          // typed more while this was saving
          onStatus(id, 'unsaved');
          schedule(id);
        } else {
          drafts.delete(id);
          onStatus(id, 'saved');
        }
        onSaved(saved);
      },
      (err: unknown) => {
        // keep the text and let the user retry, instead of retrying forever on our own
        draft.running = null;
        draft.dirty = true;
        draft.failed = true;
        // a 400 (like "Note is too long") fails the same way every time, so say why
        draft.problem = err instanceof ApiError && err.status === 400 ? err.message : undefined;
        const conflict = err instanceof ApiError && err.status === 409 && /another tab or device/.test(err.message);
        onStatus(id, conflict ? 'conflict' : 'error');
      }
    );
    return draft.running;
  }

  // saves everything that is left for a note, without the delay.
  // gives back null when it is all saved, or the unsaved note when it didn't work
  function finish(id: number): Promise<Note | null> {
    return save(id).then(() => {
      const draft = drafts.get(id);
      if (!draft) return null;
      return draft.failed || deleting.has(id) ? draft.note : finish(id);
    });
  }

  function finishAll(): Promise<boolean> {
    return Promise.all([...drafts.keys()].map(finish)).then((left) => {
      if (left.some((note) => note !== null)) return false;
      // another note may have been edited while these were saving
      return drafts.size === 0 || finishAll();
    });
  }

  function remove(id: number): Promise<void> {
    // already being deleted, so wait for that one instead of sending a second request
    const pending = deleting.get(id);
    if (pending) return pending;

    // wait for a save that is already running, so its answer can't bring the note back
    const running = drafts.get(id)?.running ?? Promise.resolve();
    const removal = running
      // a 404 is an error here too: the backend says the same for someone else's note,
      // so it doesn't prove the note is gone and the unsaved text is kept
      .then(() => deleteNote(id))
      .then(() => {
        window.clearTimeout(drafts.get(id)?.timer);
        drafts.delete(id);
        onStatus(id, 'saved');
      })
      .finally(() => {
        deleting.delete(id);
        // still here means the delete failed, so the unsaved text has to be saved after all
        if (drafts.get(id)?.dirty) schedule(id);
      });
    deleting.set(id, removal);
    return removal;
  }

  // after a conflict: save this text over the other change
  function keepMine(id: number): Promise<Note | null> {
    const draft = drafts.get(id);
    if (draft) draft.force = true;
    return finish(id);
  }

  // after a conflict: drop this text, so the note can be opened again with the other change
  function discard(id: number): void {
    window.clearTimeout(drafts.get(id)?.timer);
    drafts.delete(id);
    versions.delete(id);
    onStatus(id, 'saved');
  }

  return {
    change,
    finish,
    finishAll,
    remove,
    keepMine,
    discard,
    hasUnsaved: () => drafts.size > 0,
    isUnsaved: (id: number) => drafts.has(id) || deleting.has(id),
    problemFor: (id: number) => drafts.get(id)?.problem,
    // with the newest version we know of, so saving it later doesn't look like a conflict
    unsavedNotes: () =>
      [...drafts.values()].map((draft) => ({ ...draft.note, version: versions.get(draft.note.id) ?? draft.note.version })),
  };
}
