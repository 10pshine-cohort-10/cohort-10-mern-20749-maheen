import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { logger } from '../config/logger';
import { findUserById } from '../repositories/userRepository';
import { AUTH_COOKIE, verifyToken } from '../utils/token';

// live updates: when a note changes, every other tab or device of the same user hears about it
// and refreshes, so nobody keeps editing an old copy
let io: Server | null = null;

// reads one cookie from the raw cookie header of the connection
function readCookie(header: string, name: string): string | undefined {
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return decodeURIComponent(rest.join('='));
  }
  return undefined;
}

// the room for one user's tabs
function room(userId: number): string {
  return `user:${userId}`;
}

export function startRealtime(server: HttpServer): void {
  io = new Server(server, {
    cors: { origin: process.env.CLIENT_URL ?? 'http://localhost:5173', credentials: true },
  });

  // same check as requireAuth: a valid login cookie for an account that still exists
  io.use((socket, next) => {
    const token = readCookie(socket.handshake.headers.cookie ?? '', AUTH_COOKIE);
    let userId: number;
    let version: number;
    try {
      ({ userId, version } = verifyToken(token ?? ''));
    } catch {
      next(new Error('Please log in to continue'));
      return;
    }
    findUserById(userId)
      .then((user) => {
        if (!user || user.tokenVersion !== version) {
          next(new Error('Please log in to continue'));
          return;
        }
        socket.data.userId = user.id;
        socket.data.version = version;
        next();
      })
      .catch((err: unknown) => {
        logger.error({ err }, 'Could not check the login of a live connection');
        next(new Error('Something went wrong'));
      });
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as number;
    void socket.join(room(userId));
    logger.debug({ userId }, 'Live connection opened');
  });
}

export function stopRealtime(): Promise<void> {
  return new Promise((resolve) => {
    if (!io) {
      resolve();
      return;
    }
    // close() would also close the http server, which the shutdown already does
    io.disconnectSockets(true);
    io = null;
    resolve();
  });
}

// tells the user's other tabs that a note changed. `exceptSocket` is the tab that made the change,
// it already knows. does nothing when live updates aren't running (for example in tests)
export function notifyUser(
  userId: number,
  event: 'note:saved' | 'note:deleted',
  payload: object,
  exceptSocket?: string
): void {
  if (!io) return;
  const target = exceptSocket ? io.to(room(userId)).except(exceptSocket) : io.to(room(userId));
  target.emit(event, payload);
}

// after a password change or reset, live connections opened with an older login are closed.
// otherwise a device that was logged out by the change would still get the user's notes
export function endOldSessions(userId: number, currentVersion: number | null): void {
  if (!io) return;
  io.in(room(userId))
    .fetchSockets()
    .then((sockets) => {
      sockets.filter((socket) => socket.data.version !== currentVersion).forEach((socket) => socket.disconnect(true));
    })
    .catch((err: unknown) => logger.error({ err, userId }, 'Could not close old live connections'));
}
