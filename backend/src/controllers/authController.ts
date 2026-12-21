import type { CookieOptions, NextFunction, Request, Response } from 'express';
import { endOldSessions } from '../realtime/socket';
import * as authService from '../services/authService';
import { toPublicUser } from '../types/user';
import { AppError } from '../utils/AppError';
import { AUTH_COOKIE, EXPECTED_USER_HEADER, signToken, TOKEN_TTL_SECONDS, verifyToken } from '../utils/token';
import type { ChangePasswordInput, LoginInput, SignupInput, UpdateProfileInput } from '../validators/authSchemas';

// httpOnly: javascript in the browser can't read it, so an XSS bug can't steal the token
// sameSite strict: the browser won't send it on requests coming from other sites (CSRF protection)
const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/',
};

export function setAuthCookie(res: Response, userId: number, tokenVersion: number): void {
  res.cookie(AUTH_COOKIE, signToken(userId, tokenVersion), { ...cookieOptions, maxAge: TOKEN_TTL_SECONDS * 1000 });
}

// true when the cookie belongs to someone other than the account the tab says it shows,
// for example because another tab logged in as someone else after this tab sent its logout
function cookieIsSomeoneElse(req: Request): boolean {
  const expected = req.get(EXPECTED_USER_HEADER);
  const token: unknown = req.cookies?.[AUTH_COOKIE];
  if (!expected || typeof token !== 'string') return false;
  try {
    return String(verifyToken(token).userId) !== expected;
  } catch {
    return false;
  }
}

export async function signupHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authService.signup(req.body as SignupInput);
    setAuthCookie(res, user.id, user.tokenVersion);
    req.log.info({ userId: user.id }, 'User signed up');
    res.status(201).json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authService.login(req.body as LoginInput);
    setAuthCookie(res, user.id, user.tokenVersion);
    req.log.info({ userId: user.id }, 'User logged in');
    res.json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}

// clearCookie needs the same options the cookie was set with, otherwise the browser keeps it
export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE, cookieOptions);
}

export function logoutHandler(req: Request, res: Response): void {
  // leave a newer login from another tab alone. this tab's user is logged out either way
  if (!cookieIsSomeoneElse(req)) clearAuthCookie(res);
  req.log.info('User logged out');
  res.json({ success: true, message: 'Logged out' });
}

export function meHandler(req: Request, res: Response): void {
  res.json({ success: true, user: req.user });
}

// requireAuth runs first, so req.user is set
function currentUserId(req: Request): number {
  if (!req.user) throw new AppError('Please log in to continue', 401);
  return req.user.id;
}

export async function updateMeHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authService.updateName(currentUserId(req), (req.body as UpdateProfileInput).name);
    req.log.info({ userId: user.id }, 'Profile updated');
    res.json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function changePasswordHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await authService.changePassword(currentUserId(req), req.body as ChangePasswordInput);
    // other devices are logged out now, this browser gets a new login so it stays in
    setAuthCookie(res, user.id, user.tokenVersion);
    endOldSessions(user.id, user.tokenVersion);
    req.log.info({ userId: user.id }, 'Password changed');
    res.json({ success: true, user: toPublicUser(user) });
  } catch (err) {
    next(err);
  }
}
