import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/db';

interface ResetRow extends RowDataPacket {
  id: number;
  user_id: number;
}

// both functions below lock the user's row first and the password_resets rows second.
// using the same order everywhere means two transactions can't end up waiting on each other

async function lockUser(connection: PoolConnection, userId: number): Promise<void> {
  try {
    // FOR UPDATE holds this row until commit, so other reset work for the same user waits its turn
    await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
  } catch (err) {
    // rollback and release stay in the callers, which own the transaction
    throw new Error(`Failed to lock user ${userId} for password reset`, { cause: err });
  }
}

// saves a new reset request. any older unused links for this user stop working,
// so only the most recent email is valid
export async function createPasswordReset(userId: number, tokenHash: string, ttlMinutes: number): Promise<void> {
  let connection: PoolConnection | undefined;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // without this lock, two requests at the same moment could both delete first and then both
    // insert, leaving two working links
    await lockUser(connection, userId);
    await connection.execute('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL', [userId]);
    // expiry is calculated by mysql (NOW()) so it uses the same clock as the check below
    await connection.execute(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [userId, tokenHash, ttlMinutes]
    );

    await connection.commit();
  } catch (err) {
    if (connection) {
      await connection.rollback().catch(() => undefined);
    }
    throw new Error('Failed to save password reset', { cause: err });
  } finally {
    connection?.release();
  }
}

// if the token is valid, sets the new password and marks the link as used, all in one transaction.
// returns the user id, or null when the link is wrong, expired or already used
export async function resetPasswordWithToken(tokenHash: string, newPasswordHash: string): Promise<number | null> {
  let connection: PoolConnection | undefined;
  try {
    connection = await pool.getConnection();

    // find out whose link this is (no lock yet), so we can lock the user row first
    const [found] = await connection.execute<ResetRow[]>(
      'SELECT id, user_id FROM password_resets WHERE token_hash = ? LIMIT 1',
      [tokenHash]
    );
    if (!found[0]) {
      return null;
    }
    const userId = found[0].user_id;

    await connection.beginTransaction();
    await lockUser(connection, userId);

    // check again under the lock: the link may have been used or replaced in the meantime
    const [rows] = await connection.execute<ResetRow[]>(
      `SELECT id, user_id FROM password_resets
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
       LIMIT 1 FOR UPDATE`,
      [tokenHash]
    );
    if (!rows[0]) {
      await connection.rollback();
      return null;
    }

    await connection.execute('UPDATE users SET password_hash = ?, password_changed_at = NOW(), token_version = token_version + 1 WHERE id = ?', [
      newPasswordHash,
      userId,
    ]);
    await connection.execute('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [
      userId,
    ]);

    await connection.commit();
    return userId;
  } catch (err) {
    if (connection) {
      await connection.rollback().catch(() => undefined);
    }
    throw new Error('Failed to reset password', { cause: err });
  } finally {
    connection?.release();
  }
}
