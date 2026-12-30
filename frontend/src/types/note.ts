export interface Note {
  id: number;
  title: string;
  content: string; // html, already cleaned by the backend
  version: number; // goes up on every save
  starred: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NoteBody {
  title: string;
  content: string;
  // the version this edit started from. the backend refuses the save if someone saved in between
  version?: number;
}
