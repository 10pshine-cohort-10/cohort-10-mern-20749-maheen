import '../../src/config/env';
import { randomUUID } from 'node:crypto';
import { expect } from 'chai';
import type { RowDataPacket } from 'mysql2/promise';
import request from 'supertest';
import { app } from '../../src/app';
import { pool } from '../../src/config/db';
import type { NoteJson, NoteListResponse, NoteResponse } from '../helpers/responses';

interface SavedNote extends RowDataPacket {
  title: string;
  content: string;
}

// runs against the real database from .env. it makes two users of its own and deletes them
// (and with them their notes) at the end, so your own data is never touched
describe('notes with a real database', () => {
  const runId = randomUUID();
  const emails = [`ayesha-${runId}@example.test`, `bilal-${runId}@example.test`];
  // an agent keeps the login cookie between requests, like a browser
  const ayesha = request.agent(app);
  const bilal = request.agent(app);

  before(async () => {
    const password = randomUUID();
    const first = await ayesha.post('/api/auth/signup').send({ name: 'Ayesha', email: emails[0], password });
    const second = await bilal.post('/api/auth/signup').send({ name: 'Bilal', email: emails[1], password });
    expect([first.status, second.status], 'signup failed, is the database set up?').to.deep.equal([201, 201]);
  });

  after(async () => {
    try {
      await pool.execute('DELETE FROM users WHERE email IN (?, ?)', emails);
    } finally {
      await pool.end();
    }
  });

  async function create(user: typeof ayesha, title: string, content: string): Promise<NoteJson> {
    const res = await user.post('/api/notes').send({ title, content });
    expect(res.status).to.equal(201);
    return (res.body as NoteResponse).note;
  }

  async function savedNote(id: number): Promise<SavedNote | undefined> {
    const [rows] = await pool.execute<SavedNote[]>('SELECT title, content FROM notes WHERE id = ?', [id]);
    return rows[0];
  }

  async function listTitles(user: typeof ayesha, query: string = ''): Promise<string[]> {
    const res = await user.get(`/api/notes${query}`);
    expect(res.status).to.equal(200);
    return (res.body as NoteListResponse).notes.map((note) => note.title);
  }

  it('saves, reads, updates and deletes a note', async () => {
    const note = await create(ayesha, 'Shopping', '<p>Milk</p><script>steal()</script>');
    expect(await savedNote(note.id)).to.include({ title: 'Shopping', content: '<p>Milk</p>' });

    const updated = await ayesha.put(`/api/notes/${note.id}`).send({ title: 'Groceries', content: '<p>Eggs</p>' });
    expect(updated.status).to.equal(200);

    const read = await ayesha.get(`/api/notes/${note.id}`);
    expect((read.body as NoteResponse).note).to.include({ title: 'Groceries', content: '<p>Eggs</p>' });

    expect((await ayesha.delete(`/api/notes/${note.id}`)).status).to.equal(204);
    expect(await savedNote(note.id)).to.equal(undefined);
  });

  it("keeps one user out of another user's notes", async () => {
    const note = await create(ayesha, 'Private', '<p>secret</p>');
    await create(bilal, 'Mine', '');

    expect((await bilal.get(`/api/notes/${note.id}`)).status).to.equal(404);
    expect((await bilal.put(`/api/notes/${note.id}`).send({ title: 'changed', content: '' })).status).to.equal(404);
    expect((await bilal.delete(`/api/notes/${note.id}`)).status).to.equal(404);

    expect(await listTitles(bilal)).to.deep.equal(['Mine']);
    expect(await savedNote(note.id)).to.include({ title: 'Private', content: '<p>secret</p>' });
    await ayesha.delete(`/api/notes/${note.id}`);
  });

  it('sorts by last update, then by id, and splits into pages', async () => {
    const oldest = await create(ayesha, 'oldest', '');
    const tieLow = await create(ayesha, 'tie, lower id', '');
    const tieHigh = await create(ayesha, 'tie, higher id', '');
    const newest = await create(ayesha, 'newest', '');

    // set the times ourselves instead of waiting between the inserts
    const times: [string, number][] = [
      ['2026-01-01 10:00:00', oldest.id],
      ['2026-01-02 10:00:00', tieLow.id],
      ['2026-01-02 10:00:00', tieHigh.id],
      ['2026-01-03 10:00:00', newest.id],
    ];
    for (const [time, id] of times) {
      await pool.execute('UPDATE notes SET updated_at = ? WHERE id = ?', [time, id]);
    }

    expect(await listTitles(ayesha)).to.deep.equal(['newest', 'tie, higher id', 'tie, lower id', 'oldest']);
    expect(await listTitles(ayesha, '?page=2&limit=3')).to.deep.equal(['oldest']);
  });

  it('treats % in a search as a normal character', async () => {
    await create(ayesha, '100% done', '');

    expect(await listTitles(ayesha, '?search=%25')).to.deep.equal(['100% done']);
  });
});
