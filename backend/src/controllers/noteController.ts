import type { NextFunction, Request, Response } from 'express';
import { notifyUser } from '../realtime/socket';
import * as noteService from '../services/noteService';
import { AppError } from '../utils/AppError';
import { listNotesQuerySchema, noteIdSchema, type NoteBody, type StarBody } from '../validators/noteSchemas';

// requireAuth runs before every notes route, so req.user is always set here
function currentUserId(req: Request): number {
  if (!req.user) {
    throw new AppError('Please log in to continue', 401);
  }
  return req.user.id;
}

// the tab that made the change sends its live connection id, so it isn't told about its own change
function sourceSocket(req: Request): string | undefined {
  return req.get('X-Socket-Id') || undefined;
}

// an id like "abc" or "-1" can't match any note, so treat it as not found
function parseNoteId(req: Request): number {
  const result = noteIdSchema.safeParse(req.params.id);
  if (!result.success) {
    throw new AppError('Note not found', 404);
  }
  return result.data;
}

export async function listNotesHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = listNotesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(parsed.error.issues.map((issue) => issue.message).join(', '), 400);
    }
    const { page, limit } = parsed.data;
    const { notes, total } = await noteService.listNotes(currentUserId(req), parsed.data);
    res.json({ success: true, notes, pagination: { page, limit, total } });
  } catch (err) {
    next(err);
  }
}

export async function getNoteHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const note = await noteService.getNote(currentUserId(req), parseNoteId(req));
    res.json({ success: true, note });
  } catch (err) {
    next(err);
  }
}

export async function createNoteHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = currentUserId(req);
    const note = await noteService.createNote(userId, req.body as NoteBody);
    req.log.info({ userId, noteId: note.id }, 'Note created');
    notifyUser(userId, 'note:saved', { note }, sourceSocket(req));
    res.status(201).json({ success: true, note });
  } catch (err) {
    next(err);
  }
}

export async function updateNoteHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = currentUserId(req);
    const note = await noteService.updateNote(userId, parseNoteId(req), req.body as NoteBody);
    req.log.info({ userId, noteId: note.id }, 'Note updated');
    notifyUser(userId, 'note:saved', { note }, sourceSocket(req));
    res.json({ success: true, note });
  } catch (err) {
    next(err);
  }
}

export async function starNoteHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = currentUserId(req);
    const { starred } = req.body as StarBody;
    const note = await noteService.setStarred(userId, parseNoteId(req), starred);
    req.log.info({ userId, noteId: note.id, starred }, 'Note starred');
    notifyUser(userId, 'note:saved', { note }, sourceSocket(req));
    res.json({ success: true, note });
  } catch (err) {
    next(err);
  }
}

export async function deleteNoteHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = currentUserId(req);
    const noteId = parseNoteId(req);
    await noteService.deleteNote(userId, noteId);
    req.log.info({ userId, noteId }, 'Note deleted');
    notifyUser(userId, 'note:deleted', { id: noteId }, sourceSocket(req));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}
