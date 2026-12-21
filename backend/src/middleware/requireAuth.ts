import type { RequestHandler } from 'express';
import { findUserById } from '../repositories/userRepository';
import { AppError } from '../utils/AppError';
import { AUTH_COOKIE, EXPECTED_USER_HEADER, verifyToken } from '../utils/token';
import { toPublicUser } from '../types/user';

// protects a route: only lets the request through if it has a valid login cookie
export const requireAuth: RequestHandler = async (req, _res, next) => {
  try {
    const token: unknown = req.cookies?.[AUTH_COOKIE];
    if (typeof token !== 'string' || token.length === 0) {
      throw new AppError('Please log in to continue', 401);
    }

    const { userId, issuedAt, version } = verifyToken(token);

    // the account could have been deleted after the token was issued
    const user = await findUserById(userId);
    if (!user) {
      throw new AppError('Please log in to continue', 401);
    }

    // after a password change, tokens from before it stop working (logs out other devices).
    // accounts changed before versions existed (version 0) still use the time of the change
    const changedAt = user.passwordChangedAt ? Math.floor(user.passwordChangedAt.getTime() / 1000) : 0;
    const stale = user.tokenVersion > 0 ? version !== user.tokenVersion : issuedAt < changedAt;
    if (stale) {
      throw new AppError('Your password was changed, please log in again', 401);
    }

    // the browser shares one login cookie between tabs. a tab tells us which account it is showing,
    // so it can't change another account's notes after someone else logged in in another tab
    const expected = req.get(EXPECTED_USER_HEADER);
    if (expected && expected !== String(user.id)) {
      throw new AppError('You are logged in as someone else in another tab. Reload the page to continue.', 409);
    }

    req.user = toPublicUser(user);
    next();
  } catch (err) {
    next(err);
  }
};
