import bcrypt from 'bcryptjs';
import { expect } from 'chai';
import jwt from 'jsonwebtoken';
import sinon from 'sinon';
import request from 'supertest';
import { app } from '../src/app';
import { verifyToken } from '../src/utils/token';
import { fakeDb, loginCookie, PASSWORD, userRow, type FakeDb } from './helpers/fakes';
import type { ErrorResponse, UserResponse } from './helpers/responses';

describe('auth api', () => {
  let db: FakeDb;

  beforeEach(() => {
    db = fakeDb();
  });

  describe('POST /api/auth/signup', () => {
    const body = { name: 'Ayesha', email: 'ayesha@example.test', password: 'my-new-password' };

    it('creates the user, logs them in and never returns the password hash', async () => {
      db.execute.onFirstCall().resolves([{ insertId: 1 }, []]);
      db.execute.onSecondCall().resolves([[userRow()], []]);

      const res = await request(app).post('/api/auth/signup').send(body);

      expect(res.status).to.equal(201);
      expect((res.body as UserResponse).user).to.deep.equal({
        id: 1,
        name: 'Ayesha',
        email: 'ayesha@example.test',
        createdAt: '2026-01-01T10:00:00.000Z',
      });
      expect(res.headers['set-cookie']?.[0]).to.match(/^token=.+HttpOnly; SameSite=Strict/);
    });

    it('stores a bcrypt hash, not the password', async () => {
      db.execute.onFirstCall().resolves([{ insertId: 1 }, []]);
      db.execute.onSecondCall().resolves([[userRow()], []]);

      await request(app).post('/api/auth/signup').send(body);

      const [name, email, hash] = db.execute.firstCall.args[1] as string[];
      expect([name, email]).to.deep.equal([body.name, body.email]);
      expect(hash).to.not.equal(body.password);
      expect(await bcrypt.compare(body.password, hash as string)).to.equal(true);
    });

    it('returns 409 when the email is already used', async () => {
      db.execute.rejects(Object.assign(new Error('Duplicate entry'), { code: 'ER_DUP_ENTRY' }));

      const res = await request(app).post('/api/auth/signup').send(body);

      expect(res.status).to.equal(409);
      expect((res.body as ErrorResponse).message).to.equal('An account with this email already exists');
    });

    it('returns 400 for invalid input without touching the database', async () => {
      const res = await request(app).post('/api/auth/signup').send({ ...body, password: 'short' });

      expect(res.status).to.equal(400);
      expect((res.body as ErrorResponse).message).to.match(/at least 8 characters/);
      expect(db.execute.called).to.equal(false);
    });
  });

  describe('POST /api/auth/login', () => {
    it('logs in with the right password', async () => {
      db.execute.resolves([[userRow()], []]);

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: ' AYESHA@example.test', password: PASSWORD });

      expect(res.status).to.equal(200);
      expect((res.body as UserResponse).user.id).to.equal(1);
      expect(res.headers['set-cookie']?.[0]).to.match(/^token=.+/);
      expect(db.execute.firstCall.args[1]).to.deep.equal(['ayesha@example.test']);
    });

    it('gives the same answer for a wrong password and an unknown email', async () => {
      db.execute.onFirstCall().resolves([[userRow()], []]);
      db.execute.onSecondCall().resolves([[], []]);

      const wrongPassword = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ayesha@example.test', password: 'wrong' });
      const unknownEmail = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@example.test', password: PASSWORD });

      expect(wrongPassword.status).to.equal(401);
      expect(unknownEmail.status).to.equal(401);
      expect(wrongPassword.body as ErrorResponse).to.deep.equal(unknownEmail.body as ErrorResponse);
      expect(wrongPassword.headers['set-cookie']).to.equal(undefined);
    });

    it('hides the reason when the database fails', async () => {
      db.execute.rejects(new Error('connect ECONNREFUSED 127.0.0.1'));

      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'ayesha@example.test', password: PASSWORD });

      expect(res.status).to.equal(500);
      expect((res.body as ErrorResponse).message).to.equal('Something went wrong, please try again later');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('clears the login cookie', async () => {
      const res = await request(app).post('/api/auth/logout');

      expect(res.status).to.equal(200);
      expect(res.headers['set-cookie']?.[0]).to.match(/^token=;.*Expires=Thu, 01 Jan 1970/);
    });
  });

  describe('GET /api/auth/me', () => {
    it('returns the logged in user', async () => {
      db.execute.resolves([[userRow()], []]);

      const res = await request(app).get('/api/auth/me').set('Cookie', loginCookie(1));

      expect(res.status).to.equal(200);
      expect((res.body as UserResponse).user.email).to.equal('ayesha@example.test');
      expect((res.body as UserResponse).user).to.not.have.any.keys('passwordHash', 'password_hash');
    });

    it('returns 401 without a cookie or with a fake one', async () => {
      const noCookie = await request(app).get('/api/auth/me');
      const fakeCookie = await request(app).get('/api/auth/me').set('Cookie', 'token=made-up');

      expect(noCookie.status).to.equal(401);
      expect(fakeCookie.status).to.equal(401);
      expect(db.execute.called).to.equal(false);
    });

    it('returns 401 when the account was deleted after login', async () => {
      db.execute.resolves([[], []]);

      const res = await request(app).get('/api/auth/me').set('Cookie', loginCookie(1));

      expect(res.status).to.equal(401);
    });

    it('rejects a login from before the password was reset, but accepts one from after', async () => {
      const resetAt = new Date('2026-01-05T12:00:00Z');
      db.execute.resolves([[userRow({ password_changed_at: resetAt })], []]);

      const cookieIssuedAt = (seconds: number): string => {
        const payload = { iat: seconds, exp: Math.floor(Date.now() / 1000) + 60 };
        return `token=${jwt.sign(payload, process.env.JWT_SECRET as string, { subject: '1' })}`;
      };
      const resetSeconds = resetAt.getTime() / 1000;

      const before = await request(app).get('/api/auth/me').set('Cookie', cookieIssuedAt(resetSeconds - 1));
      const after = await request(app).get('/api/auth/me').set('Cookie', cookieIssuedAt(resetSeconds + 1));

      expect(before.status).to.equal(401);
      expect((before.body as ErrorResponse).message).to.match(/password was changed/);
      expect(after.status).to.equal(200);
    });

    it('rejects a login made before the last password change, even in the same second', async () => {
      db.execute.resolves([[userRow({ token_version: 1 })], []]);

      const old = await request(app).get('/api/auth/me').set('Cookie', loginCookie(1, 0));
      const current = await request(app).get('/api/auth/me').set('Cookie', loginCookie(1, 1));

      expect(old.status).to.equal(401);
      expect(current.status).to.equal(200);
    });
  });

  describe('logout from a tab that shows another account', () => {
    it("keeps the newer login from another tab", async () => {
      const res = await request(app).post('/api/auth/logout').set('Cookie', loginCookie(2)).set('X-User-Id', '1');

      expect(res.status).to.equal(200);
      expect(res.headers['set-cookie']).to.equal(undefined);
    });

    it('clears the cookie when it belongs to the same account', async () => {
      const res = await request(app).post('/api/auth/logout').set('Cookie', loginCookie(1)).set('X-User-Id', '1');

      expect(String(res.headers['set-cookie'])).to.match(/token=;/);
    });
  });
});

describe('profile', () => {
  let db: FakeDb;

  beforeEach(() => {
    db = fakeDb();
  });

  it('changes the name', async () => {
    db.execute.withArgs(sinon.match(/FROM users WHERE id = \?/)).resolves([[userRow({ name: 'Sara' })], []]);
    const update = db.execute.withArgs(sinon.match(/^UPDATE users SET name/)).resolves([{ affectedRows: 1 }, []]);

    const res = await request(app).patch('/api/auth/me').set('Cookie', loginCookie(1)).send({ name: '  Sara ' });

    expect(res.status).to.equal(200);
    expect(update.firstCall.args[1]).to.deep.equal(['Sara', 1]);
    expect((res.body as { user: { name: string } }).user.name).to.equal('Sara');
  });

  it('refuses a new password when the current one is wrong', async () => {
    db.execute.withArgs(sinon.match(/FROM users WHERE id = \?/)).resolves([[userRow()], []]);

    const res = await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', loginCookie(1))
      .send({ currentPassword: 'not-it', newPassword: 'brand-new-pass' });

    expect(res.status).to.equal(400);
    expect((res.body as ErrorResponse).message).to.match(/current password/);
  });

  it('changes the password, ends other logins and keeps this one', async () => {
    db.execute
      .withArgs(sinon.match(/FROM users WHERE id = \?/))
      .onFirstCall()
      .resolves([[userRow()], []])
      .onSecondCall()
      .resolves([[userRow()], []]);
    const update = db.execute
      .withArgs(sinon.match(/^UPDATE users SET password_hash/))
      .resolves([{ affectedRows: 1, insertId: 1 }, []]);

    const res = await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', loginCookie(1))
      .send({ currentPassword: PASSWORD, newPassword: 'brand-new-pass' });

    expect(res.status).to.equal(200);
    expect(update.firstCall.args[0]).to.include('token_version = LAST_INSERT_ID(token_version + 1)');
    expect(update.firstCall.args[1]).to.include(0);
    const cookie = String(res.headers['set-cookie']);
    const token = /token=([^;]+)/.exec(cookie)?.[1] ?? '';
    expect(verifyToken(token).version).to.equal(1);
  });

  it("doesn't save over a password that was reset in the meantime", async () => {
    db.execute.withArgs(sinon.match(/FROM users WHERE id = \?/)).resolves([[userRow()], []]);
    db.execute.withArgs(sinon.match(/^UPDATE users SET password_hash/)).resolves([{ affectedRows: 0 }, []]);

    const res = await request(app)
      .post('/api/auth/change-password')
      .set('Cookie', loginCookie(1))
      .send({ currentPassword: PASSWORD, newPassword: 'brand-new-pass' });

    expect(res.status).to.equal(401);
    expect(String(res.headers['set-cookie'] ?? '')).to.not.match(/token=[^;]+\./);
  });
});
