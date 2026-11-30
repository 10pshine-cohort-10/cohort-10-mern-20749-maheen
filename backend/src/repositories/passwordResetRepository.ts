import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import { pool } from '../config/db';

interface ResetRow extends RowDataPacket {
  id: number;
  user_id: number;
}

// saves a new reset request. any older unused links for this user stop working,
// so only the most recent email is valid
export async function createPasswordReset(userId: number, tokenHash: string, ttlMinutes: number): Promise<void> {
  try {
    await pool.execute('DELETE FROM password_resets WHERE user_id = ? AND used_at IS NULL', [userId]);
    // expiry is calculated by mysql (NOW()) so it uses the same clock as the check below
    await pool.execute(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [userId, tokenHash, ttlMinutes]
    );
  } catch (err) {
    throw new Error('Failed to save password reset', { cause: err });
  }
}

// if the token is valid, sets the new password and marks the link as used, all in one transaction.
// returns the user id, or null when the link is wrong, expired or already used
export async function resetPasswordWithToken(tokenHash: string, newPasswordHash: string): Promise<number | null> {
  let connection: PoolConnection | undefined;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    // FOR UPDATE locks the row, so the same link can't be used twice at the same moment
    const [rows] = await connection.execute<ResetRow[]>(
      `SELECT id, user_id FROM password_resets
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
       LIMIT 1 FOR UPDATE`,
      [tokenHash]
    );
    const reset = rows[0];
    if (!reset) {
      await connection.rollback();
      return null;
    }

    await connection.execute('UPDATE users SET password_hash = ?, password_changed_at = NOW() WHERE id = ?', [
      newPasswordHash,
      reset.user_id,
    ]);
    await connection.execute('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [
      reset.user_id,
    ]);

    await connection.commit();
    return reset.user_id;
  } catch (err) {
    if (connection) {
      await connection.rollback().catch(() => undefined);
    }
    throw new Error('Failed to reset password', { cause: err });
  } finally {
    connection?.release();
  }
}
