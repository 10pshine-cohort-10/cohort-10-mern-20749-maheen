import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/db';
import type { Note, NoteList } from '../types/note';

interface NoteRow extends RowDataPacket {
  id: number;
  title: string;
  content: string;
  version: number;
  starred: number; // mysql gives booleans back as 0 or 1
  created_at: Date;
  updated_at: Date;
}

interface CountRow extends RowDataPacket {
  total: number;
}

const NOTE_COLUMNS = 'id, title, content, version, starred, created_at, updated_at';

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    version: row.version,
    starred: Boolean(row.starred),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// % and _ are wildcards in LIKE, so escape them to search for them literally
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

export interface ListNotesOptions {
  search?: string;
  limit: number;
  offset: number;
}

// every query below filters by user_id, so a user can only ever see or change their own notes

export async function listNotes(userId: number, options: ListNotesOptions): Promise<NoteList> {
  try {
    let where = 'WHERE user_id = ?';
    const params: (string | number)[] = [userId];

    if (options.search) {
      const pattern = `%${escapeLike(options.search)}%`;
      where += ' AND (title LIKE ? OR content LIKE ?)';
      params.push(pattern, pattern);
    }

    const [countRows] = await pool.query<CountRow[]>(`SELECT COUNT(*) AS total FROM notes ${where}`, params);

    // query() instead of execute() here: mysql's prepared statements don't accept LIMIT ? reliably.
    // values are still escaped by mysql2, and limit/offset are validated numbers
    const [rows] = await pool.query<NoteRow[]>(
      `SELECT ${NOTE_COLUMNS} FROM notes ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...params, options.limit, options.offset]
    );

    return { notes: rows.map(toNote), total: Number(countRows[0]?.total ?? 0) };
  } catch (err) {
    throw new Error('Failed to list notes', { cause: err });
  }
}

export async function findNoteById(userId: number, noteId: number): Promise<Note | null> {
  try {
    const [rows] = await pool.execute<NoteRow[]>(
      `SELECT ${NOTE_COLUMNS} FROM notes WHERE id = ? AND user_id = ? LIMIT 1`,
      [noteId, userId]
    );
    return rows[0] ? toNote(rows[0]) : null;
  } catch (err) {
    throw new Error('Failed to load note', { cause: err });
  }
}

export async function createNote(userId: number, title: string, content: string): Promise<number> {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO notes (user_id, title, content) VALUES (?, ?, ?)',
      [userId, title, content]
    );
    return result.insertId;
  } catch (err) {
    throw new Error('Failed to create note', { cause: err });
  }
}

// gives back the new version, or null when the note doesn't exist, belongs to someone else, or
// (when `version` is given) was saved by someone else since that version
export async function updateNote(
  userId: number,
  noteId: number,
  title: string,
  content: string,
  version?: number
): Promise<number | null> {
  try {
    // LAST_INSERT_ID(x) makes mysql send the new version back with the result, so it is the version
    // of this save even if another one lands right after it
    const sql =
      'UPDATE notes SET title = ?, content = ?, version = LAST_INSERT_ID(version + 1) WHERE id = ? AND user_id = ?';
    const [result] = await pool.execute<ResultSetHeader>(
      version === undefined ? sql : `${sql} AND version = ?`,
      version === undefined ? [title, content, noteId, userId] : [title, content, noteId, userId, version]
    );
    return result.affectedRows > 0 ? result.insertId : null;
  } catch (err) {
    throw new Error('Failed to update note', { cause: err });
  }
}

// a star only changes how the note looks, so it keeps the note's version and its edited time
export async function setStarred(userId: number, noteId: number, starred: boolean): Promise<boolean> {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE notes SET starred = ?, updated_at = updated_at WHERE id = ? AND user_id = ?',
      [starred, noteId, userId]
    );
    return result.affectedRows > 0;
  } catch (err) {
    throw new Error('Failed to star note', { cause: err });
  }
}

export async function deleteNote(userId: number, noteId: number): Promise<boolean> {
  try {
    const [result] = await pool.execute<ResultSetHeader>('DELETE FROM notes WHERE id = ? AND user_id = ?', [
      noteId,
      userId,
    ]);
    return result.affectedRows > 0;
  } catch (err) {
    throw new Error('Failed to delete note', { cause: err });
  }
}
