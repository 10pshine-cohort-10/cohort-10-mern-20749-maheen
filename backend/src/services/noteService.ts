import * as noteRepository from '../repositories/noteRepository';
import { AppError } from '../utils/AppError';
import { sanitizeNoteHtml } from '../utils/sanitizeNoteHtml';
import type { Note, NoteList } from '../types/note';
import type { ListNotesQuery, NoteBody } from '../validators/noteSchemas';

// same message for "doesn't exist" and "belongs to someone else", so ids of other users' notes
// can't be discovered
function notFound(): AppError {
  return new AppError('Note not found', 404);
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
    const noteId = await noteRepository.createNote(userId, body.title, sanitizeNoteHtml(body.content));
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
    const updated = await noteRepository.updateNote(userId, noteId, body.title, sanitizeNoteHtml(body.content));
    if (!updated) throw notFound();
    const note = await noteRepository.findNoteById(userId, noteId);
    if (!note) throw notFound();
    return note;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Could not update note', { cause: err });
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
