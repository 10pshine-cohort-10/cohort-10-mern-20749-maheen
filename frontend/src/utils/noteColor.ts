import type { CSSProperties } from 'react';
import type { Note } from '../types/note';

export type NoteColor = 'clear' | 'lilac' | 'lime' | 'dark';

const starColors: NoteColor[] = ['lilac', 'lime', 'dark'];

// notes are clear until starred. a starred note always gets the same color, picked from its id
export function noteColor(note: Pick<Note, 'id' | 'starred'>): NoteColor {
  return note.starred ? starColors[note.id % starColors.length] : 'clear';
}

// the name links a tile to the popup, so the browser grows one into the other
export function transitionName(id: number): CSSProperties {
  return { viewTransitionName: `note-${id}` };
}
