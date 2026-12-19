import type { Note, NoteBody } from '../types/note';
import { apiRequest } from './client';

interface NoteResponse {
  note: Note;
}

interface NoteListResponse {
  notes: Note[];
  pagination: { page: number; limit: number; total: number };
}

// the backend sends the latest edited notes first
export function listNotes(search: string): Promise<Note[]> {
  const params = new URLSearchParams({ limit: '100' });
  if (search) params.set('search', search);
  return apiRequest<NoteListResponse>(`/notes?${params.toString()}`).then((data) => data.notes);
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
