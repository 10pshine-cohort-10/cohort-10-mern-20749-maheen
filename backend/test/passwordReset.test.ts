import { createHash } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import bcrypt from 'bcryptjs';
import { expect } from 'chai';
import type { PoolConnection } from 'mysql2/promise';
import nodemailer, { type Transporter } from 'nodemailer';
import sinon, { type SinonStub } from 'sinon';
import request from 'supertest';
import { app } from '../src/app';
import { pool } from '../src/config/db';
import type { MailMessage } from '../src/services/mailer';
import { fakeDb, userRow, type FakeDb } from './helpers/fakes';
import type { ErrorResponse, MessageResponse } from './helpers/responses';

interface FakeConnection {
  execute: SinonStub;
  beginTransaction: SinonStub;
  commit: SinonStub;
  rollback: SinonStub;
  release: SinonStub;
}

// the reset work runs in the background after the reply, so wait until it got where we expect
async function waitUntil(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (condition()) return;
    await sleep(10);
  }
  throw new Error('Timed out waiting for the background work');
}

const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex');

describe('password reset api', () => {
  // the mailer creates its transporter once and keeps it, so all tests share this fake one
  const sendMail = sinon.stub();
  let db: FakeDb;
  let connection: FakeConnection;

  beforeEach(() => {
    db = fakeDb();
    connection = {
      execute: sinon.stub().resolves([[], []]),
      beginTransaction: sinon.stub().resolves(),
      commit: sinon.stub().resolves(),
      rollback: sinon.stub().resolves(),
      release: sinon.stub(),
    };
    sinon.stub(pool, 'getConnection').resolves(connection as unknown as PoolConnection);

    process.env.SMTP_HOST = 'smtp.example.test';
    sendMail.reset();
    sendMail.resolves();
    sinon.stub(nodemailer, 'createTransport').returns({ sendMail } as unknown as Transporter);
  });

  afterEach(() => {
    delete process.env.SMTP_HOST;
  });

  describe('POST /api/auth/forgot-password', () => {
    it('emails a link and stores only the hash of its token', async () => {
      db.execute.resolves([[userRow()], []]);

      const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ayesha@example.test' });
      expect(res.status).to.equal(200);
      await waitUntil(() => sendMail.called);

      const mail = sendMail.firstCall.args[0] as MailMessage;
      expect(mail.to).to.equal('ayesha@example.test');
      const token = /reset-password\?token=([a-f0-9]{64})/.exec(mail.text)?.[1] as string;
      expect(token).to.have.length(64);

      const insert = connection.execute.getCalls().find((call) => /^INSERT/.test(call.args[0] as string));
      expect(insert?.args[1]).to.deep.equal([1, sha256(token), 30]);
      expect(connection.commit.calledOnce).to.equal(true);
      expect(connection.release.calledOnce).to.equal(true);
    });

    it('removes older unused links first, so only the newest one works', async () => {
      db.execute.resolves([[userRow()], []]);

      await request(app).post('/api/auth/forgot-password').send({ email: 'ayesha@example.test' });
      await waitUntil(() => connection.commit.called);

      const commands = connection.execute.getCalls().map((call) => (call.args[0] as string).split(' ')[0]);
      expect(commands).to.deep.equal(['SELECT', 'DELETE', 'INSERT']);
    });

    it('gives the same reply for an unknown email, but sends nothing', async () => {
      db.execute.onFirstCall().resolves([[userRow()], []]);
      db.execute.onSecondCall().resolves([[], []]);

      const known = await request(app).post('/api/auth/forgot-password').send({ email: 'ayesha@example.test' });
      await waitUntil(() => sendMail.called);
      const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nobody@example.test' });
      await waitUntil(() => db.execute.calledTwice);
      await sleep(20);

      expect(unknown.status).to.equal(known.status);
      expect(unknown.body as MessageResponse).to.deep.equal(known.body as MessageResponse);
      expect(sendMail.calledOnce).to.equal(true);
    });

    it('still replies normally when the email cannot be sent', async () => {
      db.execute.resolves([[userRow()], []]);
      sendMail.rejects(new Error('smtp is down'));

      const res = await request(app).post('/api/auth/forgot-password').send({ email: 'ayesha@example.test' });
      await waitUntil(() => sendMail.called);

      expect(res.status).to.equal(200);
    });

    it('escapes html in the name', async () => {
      db.execute.resolves([[userRow({ name: '<b>Ayesha</b>' })], []]);

      await request(app).post('/api/auth/forgot-password').send({ email: 'ayesha@example.test' });
      await waitUntil(() => sendMail.called);

      const mail = sendMail.firstCall.args[0] as MailMessage;
      expect(mail.html).to.include('&lt;b&gt;Ayesha&lt;/b&gt;');
      expect(mail.html).to.not.include('<b>');
    });
  });

  describe('POST /api/auth/reset-password', () => {
    const token = 'ab'.repeat(32);
    const password = 'a-brand-new-password';
    const findLink = sinon.match(/^SELECT id, user_id FROM password_resets WHERE token_hash = \? LIMIT 1$/);
    const checkLink = sinon.match(/used_at IS NULL AND expires_at > NOW\(\)/);

    it('saves the new password, marks the link used and clears the login cookie', async () => {
      connection.execute.withArgs(findLink, [sha256(token)]).resolves([[{ id: 5, user_id: 1 }], []]);
      connection.execute.withArgs(checkLink, [sha256(token)]).resolves([[{ id: 5, user_id: 1 }], []]);
      const updateUser = connection.execute.withArgs(sinon.match(/^UPDATE users/));
      const markUsed = connection.execute.withArgs(sinon.match(/^UPDATE password_resets SET used_at = NOW\(\)/));

      const res = await request(app).post('/api/auth/reset-password').send({ token, password });

      expect(res.status).to.equal(200);
      expect(res.headers['set-cookie']?.[0]).to.match(/^token=;/);
      const [hash, userId] = updateUser.firstCall.args[1] as [string, number];
      expect(userId).to.equal(1);
      expect(await bcrypt.compare(password, hash)).to.equal(true);
      expect(updateUser.firstCall.args[0]).to.include('password_changed_at = NOW(), token_version = token_version + 1');
      expect(markUsed.calledOnce).to.equal(true);
      expect(connection.commit.calledOnce).to.equal(true);
    });

    it('returns 400 for an unknown link', async () => {
      const res = await request(app).post('/api/auth/reset-password').send({ token, password });

      expect(res.status).to.equal(400);
      expect((res.body as ErrorResponse).message).to.equal('This reset link is invalid or has expired');
      expect(connection.release.calledOnce).to.equal(true);
    });

    it('returns 400 for a used or expired link and changes nothing', async () => {
      connection.execute.withArgs(findLink).resolves([[{ id: 5, user_id: 1 }], []]);
      connection.execute.withArgs(checkLink).resolves([[], []]);

      const res = await request(app).post('/api/auth/reset-password').send({ token, password });

      expect(res.status).to.equal(400);
      expect(connection.execute.calledWith(sinon.match(/^UPDATE/))).to.equal(false);
      expect(connection.rollback.calledOnce).to.equal(true);
      expect(connection.commit.called).to.equal(false);
    });

    it('undoes everything when the database fails halfway', async () => {
      connection.execute.withArgs(findLink).resolves([[{ id: 5, user_id: 1 }], []]);
      connection.execute.withArgs(checkLink).resolves([[{ id: 5, user_id: 1 }], []]);
      connection.execute.withArgs(sinon.match(/^UPDATE password_resets/)).rejects(new Error('lost connection'));

      const res = await request(app).post('/api/auth/reset-password').send({ token, password });

      expect(res.status).to.equal(500);
      expect(connection.rollback.calledOnce).to.equal(true);
      expect(connection.commit.called).to.equal(false);
      expect(connection.release.calledOnce).to.equal(true);
    });
  });
});
