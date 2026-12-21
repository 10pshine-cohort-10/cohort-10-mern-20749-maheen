import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/db';
import { AppError } from '../utils/AppError';
import type { UserRecord } from '../types/user';

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  password_changed_at: Date | null;
  token_version: number;
  created_at: Date;
}

const USER_COLUMNS = 'id, name, email, password_hash, password_changed_at, token_version, created_at';

function toUserRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    passwordChangedAt: row.password_changed_at,
    tokenVersion: row.token_version ?? 0,
    createdAt: row.created_at,
  };
}

export async function findUserByEmail(email: string): Promise<UserRecord | null> {
  try {
    // ? placeholders let mysql2 escape the value, which prevents sql injection
    const [rows] = await pool.execute<UserRow[]>(`SELECT ${USER_COLUMNS} FROM users WHERE email = ? LIMIT 1`, [email]);
    return rows[0] ? toUserRecord(rows[0]) : null;
  } catch (err) {
    // keep the original mysql error as the cause so it still shows up in the logs
    throw new Error('Failed to look up user by email', { cause: err });
  }
}

export async function findUserById(id: number): Promise<UserRecord | null> {
  try {
    const [rows] = await pool.execute<UserRow[]>(`SELECT ${USER_COLUMNS} FROM users WHERE id = ? LIMIT 1`, [id]);
    return rows[0] ? toUserRecord(rows[0]) : null;
  } catch (err) {
    throw new Error('Failed to look up user by id', { cause: err });
  }
}

export async function createUser(name: string, email: string, passwordHash: string): Promise<number> {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
      [name, email, passwordHash]
    );
    return result.insertId;
  } catch (err) {
    // the unique key on email catches duplicates, even if two signups happen at the same time
    if ((err as { code?: string }).code === 'ER_DUP_ENTRY') {
      throw new AppError('An account with this email already exists', 409);
    }
    throw new Error('Failed to create user', { cause: err });
  }
}

export async function updateUserName(id: number, name: string): Promise<void> {
  try {
    await pool.execute('UPDATE users SET name = ? WHERE id = ?', [name, id]);
  } catch (err) {
    throw new Error('Failed to update the name', { cause: err });
  }
}

// raises token_version too, so every login made with the old password stops working.
// only saves when token_version is still `fromVersion`, so a reset that happened in between isn't
// overwritten. gives back the new version, or null when it changed
export async function updateUserPassword(id: number, passwordHash: string, fromVersion: number): Promise<number | null> {
  try {
    const [result] = await pool.execute<ResultSetHeader>(
      'UPDATE users SET password_hash = ?, password_changed_at = NOW(), token_version = LAST_INSERT_ID(token_version + 1) ' +
        'WHERE id = ? AND token_version = ?',
      [passwordHash, id, fromVersion]
    );
    return result.affectedRows > 0 ? result.insertId : null;
  } catch (err) {
    throw new Error('Failed to update the password', { cause: err });
  }
}
