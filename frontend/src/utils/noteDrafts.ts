import { ApiError } from '../api/client';
import { deleteNote, updateNote } from '../api/notes';
import type { Note } from '../types/note';

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

export const UNTITLED = 'Untitled';
const SAVE_DELAY_MS = 800;

interface Draft {
  note: Note; // the note with the text that is on screen
  dirty: boolean; // has changes that were not sent yet
  failed: boolean;
  running: Promise<void> | null; // the save request that is on its way
  timer?: number;
}

interface NoteDraftsOptions {
  onStatus: (id: number, status: SaveStatus) => void;
  onSaved: (note: Note) => void;
}

export type NoteDrafts = ReturnType<typeof createNoteDrafts>;

// holds text that isn't saved yet and does the autosave. it lives in the notes page and not in the
// editor, so the text is still here if a save fails after the user opened another note
export function createNoteDrafts({ onStatus, onSaved }: NoteDraftsOptions) {
  const drafts = new Map<number, Draft>();
  const deleting = new Map<number, Promise<void>>();

  function schedule(id: number): void {
    const draft = drafts.get(id);
    if (!draft) return;
    window.clearTimeout(draft.timer);
    draft.timer = window.setTimeout(() => void save(id), SAVE_DELAY_MS);
  }

  function change(note: Note): void {
    const draft = drafts.get(note.id) ?? { note, dirty: true, failed: false, running: null };
    draft.note = note;
    draft.dirty = true;
    draft.failed = false;
    drafts.set(note.id, draft);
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

    draft.running = updateNote(id, { title: title.trim() || UNTITLED, content }).then(
      (saved) => {
        draft.running = null;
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
      () => {
        // keep the text and let the user retry, instead of retrying forever on our own
        draft.running = null;
        draft.dirty = true;
        draft.failed = true;
        onStatus(id, 'error');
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
      .then(() => deleteNote(id))
      .catch((err: unknown) => {
        // already deleted somewhere else, that's what we wanted anyway
        if (err instanceof ApiError && err.status === 404) return;
        throw err;
      })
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

  return { change, finish, finishAll, remove, hasUnsaved: () => drafts.size > 0 };
}
