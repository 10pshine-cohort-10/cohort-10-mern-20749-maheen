import * as noteRepository from '../repositories/noteRepository';
import { AppError } from '../utils/AppError';
import { sanitizeNoteHtml } from '../utils/sanitizeNoteHtml';
import type { Note, NoteList } from '../types/note';
import { NOTE_CONTENT_MAX_LENGTH, type ListNotesQuery, type NoteBody } from '../validators/noteSchemas';

// same message for "doesn't exist" and "belongs to someone else", so ids of other users' notes
// can't be discovered
function notFound(): AppError {
  return new AppError('Note not found', 404);
}

// cleaning adds target and rel to every link, so the saved html can be longer than what was sent.
// check the length again here, otherwise a note could be saved that can't be saved again unchanged
function cleanContent(html: string): string {
  const clean = sanitizeNoteHtml(html);
  if (clean.length > NOTE_CONTENT_MAX_LENGTH) {
    throw new AppError('Note is too long', 400);
  }
  return clean;
}

export async function listNotes(userId: number, query: ListNotesQuery): Promise<NoteList> {
  try {
    return await noteRepository.listNotes(userId, {
      search: query.search || undefined,
      limit: query.limit,
      offset: (query.page - 1) * query.limit,
    });
  } catch (err) {
    throw new Error('Could not list notes', { cause: err });
  }
}

export async function getNote(userId: number, noteId: number): Promise<Note> {
  try {
    const note = await noteRepository.findNoteById(userId, noteId);
    if (!note) throw notFound();
    return note;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Could not load note', { cause: err });
  }
}

export async function createNote(userId: number, body: NoteBody): Promise<Note> {
  try {
    const noteId = await noteRepository.createNote(userId, body.title, cleanContent(body.content));
    const note = await noteRepository.findNoteById(userId, noteId);
    if (!note) throw new AppError('Could not create the note', 500);
    return note;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Could not create note', { cause: err });
  }
}

export async function updateNote(userId: number, noteId: number, body: NoteBody): Promise<Note> {
  try {
    const content = cleanContent(body.content);
    const version = await noteRepository.updateNote(userId, noteId, body.title, content, body.version);
    if (version === null) {
      // the note is still there, so it was saved somewhere else after the version this edit started from
      const current = body.version === undefined ? null : await noteRepository.findNoteById(userId, noteId);
      if (current) {
        throw new AppError('This note was changed in another tab or device. Reload it to see the latest version.', 409);
      }
      throw notFound();
    }
    const note = await noteRepository.findNoteById(userId, noteId);
    if (!note) throw notFound();
    // another tab can save between the update and this read. answer with what this save wrote,
    // so the editor never takes a version it hasn't seen
    return { ...note, title: body.title, content, version };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Could not update note', { cause: err });
  }
}

export async function setStarred(userId: number, noteId: number, starred: boolean): Promise<Note> {
  try {
    const found = await noteRepository.setStarred(userId, noteId, starred);
    if (!found) throw notFound();
    const note = await noteRepository.findNoteById(userId, noteId);
    if (!note) throw notFound();
    return note;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Could not star note', { cause: err });
  }
}

export async function deleteNote(userId: number, noteId: number): Promise<void> {
  try {
    const deleted = await noteRepository.deleteNote(userId, noteId);
    if (!deleted) throw notFound();
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Could not delete note', { cause: err });
  }
}
