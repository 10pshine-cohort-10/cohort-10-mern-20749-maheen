import type { Note, NoteBody } from '../types/note';
import { apiRequest } from './client';

interface NoteResponse {
  note: Note;
}

interface NoteListResponse {
  notes: Note[];
  pagination: { page: number; limit: number; total: number };
}

export interface NoteList {
  notes: Note[];
  total: number;
}

function listPage(search: string, page: number): Promise<NoteListResponse> {
  const params = new URLSearchParams({ page: String(page), limit: '100' });
  if (search) params.set('search', search);
  return apiRequest<NoteListResponse>(`/notes?${params.toString()}`);
}

// loads the first `pages` pages together, latest edited notes first
export function listNotes(search: string, pages: number): Promise<NoteList> {
  const requests = Array.from({ length: pages }, (_, index) => listPage(search, index + 1));
  return Promise.all(requests).then((results) => {
    // a note can move to another page between two requests. keep it once, the newest copy
    const byId = new Map<number, Note>();
    for (const note of results.flatMap((result) => result.notes)) {
      const seen = byId.get(note.id);
      // the version goes up on every save, the time can be the same for two saves
      if (!seen || note.version > seen.version) byId.set(note.id, note);
    }
    return { notes: [...byId.values()], total: results[0].pagination.total };
  });
}

export function getNote(id: number): Promise<Note> {
  return apiRequest<NoteResponse>(`/notes/${id}`).then((data) => data.note);
}

export function createNote(body: NoteBody): Promise<Note> {
  return apiRequest<NoteResponse>('/notes', 'POST', body).then((data) => data.note);
}

export function updateNote(id: number, body: NoteBody): Promise<Note> {
  return apiRequest<NoteResponse>(`/notes/${id}`, 'PUT', body).then((data) => data.note);
}

export function deleteNote(id: number): Promise<void> {
  return apiRequest<void>(`/notes/${id}`, 'DELETE');
}

export function starNote(id: number, starred: boolean): Promise<Note> {
  return apiRequest<NoteResponse>(`/notes/${id}/star`, 'PATCH', { starred }).then((data) => data.note);
}
