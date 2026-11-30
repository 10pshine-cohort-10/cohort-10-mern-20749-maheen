import type { NextFunction, Request, Response } from 'express';
import { requestPasswordReset, resetPassword } from '../services/passwordResetService';
import { clearAuthCookie } from './authController';
import type { ForgotPasswordInput, ResetPasswordInput } from '../validators/passwordResetSchemas';

export async function forgotPasswordHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { email } = req.body as ForgotPasswordInput;
    await requestPasswordReset(email, req.log);
    // same reply whether or not the account exists
    res.json({
      success: true,
      message: 'If an account exists for that email, we have sent a link to reset the password',
    });
  } catch (err) {
    next(err);
  }
}

export async function resetPasswordHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, password } = req.body as ResetPasswordInput;
    const userId = await resetPassword(token, password);
    // the old login in this browser is no longer valid, so remove it
    clearAuthCookie(res);
    req.log.info({ userId }, 'Password reset completed');
    res.json({ success: true, message: 'Your password has been updated, please log in' });
  } catch (err) {
    next(err);
  }
}
