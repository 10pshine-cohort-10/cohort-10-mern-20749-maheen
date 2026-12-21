import type { AddressInfo } from 'node:net';
import { createServer, type Server } from 'node:http';
import { expect } from 'chai';
import { io as connect, type Socket } from 'socket.io-client';
import { endOldSessions, notifyUser, startRealtime, stopRealtime } from '../src/realtime/socket';
import { fakeDb, loginCookie, userRow } from './helpers/fakes';

describe('live updates', () => {
  let server: Server;
  let url: string;
  const sockets: Socket[] = [];

  beforeEach((done) => {
    server = createServer();
    startRealtime(server);
    server.listen(0, () => {
      url = `http://localhost:${(server.address() as AddressInfo).port}`;
      done();
    });
  });

  afterEach(async () => {
    sockets.forEach((socket) => socket.close());
    sockets.length = 0;
    await stopRealtime();
    await new Promise((resolve) => server.close(resolve));
  });

  function open(cookie?: string): Socket {
    const socket = connect(url, { extraHeaders: cookie ? { Cookie: cookie } : {}, transports: ['websocket'] });
    sockets.push(socket);
    return socket;
  }

  it('refuses a connection without a login', (done) => {
    open().on('connect_error', (err) => {
      expect(err.message).to.equal('Please log in to continue');
      done();
    });
  });

  it("sends a note change to the user's other tabs, not to the tab that made it", (done) => {
    fakeDb().execute.resolves([[userRow({ id: 1 })], []]);
    const editing = open(loginCookie(1));
    const other = open(loginCookie(1));
    let connected = 0;

    editing.on('note:saved', () => done(new Error('the tab that saved should not hear about it')));
    other.on('note:saved', (payload: { note: { id: number } }) => {
      expect(payload.note.id).to.equal(7);
      // give the editing tab a moment, it must stay quiet
      setTimeout(done, 100);
    });
    const ready = (): void => {
      connected += 1;
      if (connected === 2) setTimeout(() => notifyUser(1, 'note:saved', { note: { id: 7 } }, editing.id), 50);
    };
    editing.on('connect', ready);
    other.on('connect', ready);
  });

  it('closes live connections that use a login from before a password change', (done) => {
    fakeDb().execute.resolves([[userRow({ id: 1, token_version: 0 })], []]);
    const old = open(loginCookie(1, 0));
    old.on('connect', () => {
      old.on('disconnect', (reason) => {
        expect(reason).to.equal('io server disconnect');
        done();
      });
      endOldSessions(1, 1);
    });
  });
});
