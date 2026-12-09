export interface Note {
  id: number;
  title: string;
  content: string; // html from the rich text editor, already sanitized
  createdAt: Date;
  updatedAt: Date;
}

export interface NoteList {
  notes: Note[];
  total: number; // all matching notes, not just this page
}
