import type { NextFunction, Request, Response } from 'express';
import { requestPasswordReset, resetPassword } from '../services/passwordResetService';
import { endOldSessions } from '../realtime/socket';
import { clearAuthCookie } from './authController';
import type { ForgotPasswordInput, ResetPasswordInput } from '../validators/passwordResetSchemas';

export function forgotPasswordHandler(req: Request, res: Response): void {
  const { email } = req.body as ForgotPasswordInput;
  // runs in the background, so we reply the same way whether or not the account exists
  requestPasswordReset(email, req.log);
  res.json({
    success: true,
    message: 'If an account exists for that email, we have sent a link to reset the password',
  });
}

export async function resetPasswordHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, password } = req.body as ResetPasswordInput;
    const userId = await resetPassword(token, password);
    // the old login in this browser is no longer valid, so remove it
    clearAuthCookie(res);
    // every login of this account is old now, live ones included
    endOldSessions(userId, null);
    req.log.info({ userId }, 'Password reset completed');
    res.json({ success: true, message: 'Your password has been updated, please log in' });
  } catch (err) {
    next(err);
  }
}
