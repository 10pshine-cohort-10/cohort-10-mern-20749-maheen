import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Logger } from 'pino';
import { findUserByEmail } from '../repositories/userRepository';
import { createPasswordReset, resetPasswordWithToken } from '../repositories/passwordResetRepository';
import { AppError } from '../utils/AppError';
import { sendMail } from './mailer';
import { SALT_ROUNDS } from './authService';

const RESET_TTL_MINUTES = 30;

// we store this hash, never the token itself. if the database leaked, the links would be useless
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendResetEmail(to: string, name: string, link: string): Promise<void> {
  const safeName = escapeHtml(name); // the name is user input, so it must not be treated as html
  await sendMail({
    to,
    subject: 'Reset your Notes App password',
    text: `Hi ${name},\n\nUse this link to set a new password. It works once and expires in ${RESET_TTL_MINUTES} minutes:\n${link}\n\nIf you didn't ask for this, you can ignore this email.`,
    html: `<p>Hi ${safeName},</p>
<p>Use the link below to set a new password. It works once and expires in ${RESET_TTL_MINUTES} minutes.</p>
<p><a href="${link}">Reset my password</a></p>
<p>If you didn't ask for this, you can ignore this email.</p>`,
  });
}

// always finishes the same way, whether or not the email has an account
export async function requestPasswordReset(email: string, log: Logger): Promise<void> {
  try {
    const user = await findUserByEmail(email);
    if (!user) {
      log.info('Password reset requested for an unknown email');
      return;
    }

    const token = randomBytes(32).toString('hex');
    await createPasswordReset(user.id, hashToken(token), RESET_TTL_MINUTES);

    const clientUrl = process.env.CLIENT_URL ?? 'http://localhost:5173';
    const link = `${clientUrl}/reset-password?token=${token}`;

    // not awaited on purpose: waiting for the mail server would make this request slower only
    // when the account exists, and that difference would reveal which emails are registered
    sendResetEmail(user.email, user.name, link).catch((err: unknown) => {
      log.error({ err, userId: user.id }, 'Could not send password reset email');
    });
    log.info({ userId: user.id }, 'Password reset email queued');
  } catch (err) {
    throw new Error('Password reset request failed', { cause: err });
  }
}

export async function resetPassword(token: string, newPassword: string): Promise<number> {
  try {
    const passwordHash = await bcrypt.hash(newPassword, SALT_ROUNDS);
    const userId = await resetPasswordWithToken(hashToken(token), passwordHash);
    if (userId === null) {
      throw new AppError('This reset link is invalid or has expired', 400);
    }
    return userId;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new Error('Password reset failed', { cause: err });
  }
}
