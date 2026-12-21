import jwt from 'jsonwebtoken';
import { AppError } from './AppError';

export const AUTH_COOKIE = 'token';
// sent by the react app with the id of the user it shows
export const EXPECTED_USER_HEADER = 'X-User-Id';
export const TOKEN_TTL_SECONDS = 60 * 60 * 24; // 1 day

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set');
  }
  return secret;
}

// version is the user's token_version. changing the password raises it, which ends older logins
export function signToken(userId: number, version: number = 0): string {
  return jwt.sign({ ver: version }, getSecret(), {
    subject: String(userId),
    expiresIn: TOKEN_TTL_SECONDS,
    algorithm: 'HS256',
  });
}

export interface VerifiedToken {
  userId: number;
  issuedAt: number; // unix time in seconds
  version: number;
}

// returns who the token belongs to and when it was made, otherwise throws a 401
export function verifyToken(token: string): VerifiedToken {
  let payload: string | jwt.JwtPayload;
  try {
    // pin the algorithm so a token signed some other way is rejected
    payload = jwt.verify(token, getSecret(), { algorithms: ['HS256'] });
  } catch {
    throw new AppError('Your session has expired, please log in again', 401);
  }

  if (typeof payload === 'string') {
    throw new AppError('Your session has expired, please log in again', 401);
  }
  const userId = Number(payload.sub);
  const issuedAt = payload.iat;
  if (!Number.isInteger(userId) || userId <= 0 || typeof issuedAt !== 'number') {
    throw new AppError('Your session has expired, please log in again', 401);
  }
  // tokens made before versions existed count as version 0
  const version = typeof payload.ver === 'number' ? payload.ver : 0;
  return { userId, issuedAt, version };
}
