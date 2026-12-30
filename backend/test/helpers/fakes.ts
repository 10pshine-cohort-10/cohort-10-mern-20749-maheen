import bcrypt from 'bcryptjs';
import sinon, { type SinonStub } from 'sinon';
import { pool } from '../../src/config/db';
import { AUTH_COOKIE, signToken } from '../../src/utils/token';

export const PASSWORD = 'correct-password';
// cost 4 is the lowest bcrypt allows. fine for a fake user and keeps the tests fast
const PASSWORD_HASH = bcrypt.hashSync(PASSWORD, 4);

// rows as mysql returns them
export interface FakeUserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  password_changed_at: Date | null;
  token_version: number;
  created_at: Date;
}

export interface FakeNoteRow {
  id: number;
  title: string;
  content: string;
  version: number;
  starred: number;
  created_at: Date;
  updated_at: Date;
}

export function userRow(overrides: Partial<FakeUserRow> = {}): FakeUserRow {
  return {
    id: 1,
    name: 'Ayesha',
    email: 'ayesha@example.test',
    password_hash: PASSWORD_HASH,
    password_changed_at: null,
    token_version: 0,
    created_at: new Date('2026-01-01T10:00:00Z'),
    ...overrides,
  };
}

export function noteRow(overrides: Partial<FakeNoteRow> = {}): FakeNoteRow {
  return {
    id: 7,
    title: 'Shopping',
    content: '<p>Milk</p>',
    version: 1,
    starred: 0,
    created_at: new Date('2026-01-02T10:00:00Z'),
    updated_at: new Date('2026-01-02T10:00:00Z'),
    ...overrides,
  };
}

export interface FakeDb {
  execute: SinonStub;
  query: SinonStub;
}

// replaces the pool's query functions. a query the test didn't prepare an answer for fails loudly
export function fakeDb(): FakeDb {
  const execute = sinon.stub(pool, 'execute');
  const query = sinon.stub(pool, 'query');
  execute.rejects(new Error('Unexpected execute() in test'));
  query.rejects(new Error('Unexpected query() in test'));
  return { execute, query };
}

// a login cookie for the given user, like the one the browser would send
export function loginCookie(userId: number = 1, tokenVersion: number = 0): string {
  return `${AUTH_COOKIE}=${signToken(userId, tokenVersion)}`;
}
