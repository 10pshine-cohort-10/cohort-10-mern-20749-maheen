export interface Note {
  id: number;
  title: string;
  content: string; // html, already cleaned by the backend
  createdAt: string;
  updatedAt: string;
}

export interface NoteBody {
  title: string;
  content: string;
}
