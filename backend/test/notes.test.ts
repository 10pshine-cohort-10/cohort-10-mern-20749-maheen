import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';
import { app } from '../src/app';
import { sanitizeNoteHtml } from '../src/utils/sanitizeNoteHtml';
import { fakeDb, loginCookie, noteRow, userRow, type FakeDb } from './helpers/fakes';
import type { ErrorResponse, NoteListResponse, NoteResponse } from './helpers/responses';

describe('notes api', () => {
  const userId = 1;
  const cookie = loginCookie(userId);
  let db: FakeDb;

  beforeEach(() => {
    db = fakeDb();
    // requireAuth loads the logged in user before every notes request
    db.execute.withArgs(sinon.match(/FROM users WHERE id = \?/)).resolves([[userRow({ id: userId })], []]);
  });

  it('needs a login on every route', async () => {
    const responses = [
      await request(app).get('/api/notes'),
      await request(app).post('/api/notes').send({ title: 'a', content: '' }),
      await request(app).get('/api/notes/7'),
      await request(app).put('/api/notes/7').send({ title: 'a', content: '' }),
      await request(app).delete('/api/notes/7'),
    ];

    expect(responses.map((res) => res.status)).to.deep.equal([401, 401, 401, 401, 401]);
    expect(db.execute.called).to.equal(false);
  });

  describe('GET /api/notes', () => {
    function prepareList(total: number): void {
      db.query.withArgs(sinon.match(/COUNT\(\*\)/)).resolves([[{ total }], []]);
      db.query.withArgs(sinon.match(/^SELECT id, title/)).resolves([[noteRow()], []]);
    }

    it("lists only the logged in user's notes", async () => {
      prepareList(1);

      const res = await request(app).get('/api/notes').set('Cookie', cookie);

      expect(res.status).to.equal(200);
      expect((res.body as NoteListResponse).notes).to.have.length(1);
      expect((res.body as NoteListResponse).notes[0]).to.include({ id: 7, title: 'Shopping', content: '<p>Milk</p>' });
      expect((res.body as NoteListResponse).pagination).to.deep.equal({ page: 1, limit: 20, total: 1 });

      const [countCall, listCall] = db.query.getCalls();
      expect(countCall?.args[0]).to.match(/WHERE user_id = \?/);
      expect(countCall?.args[1]).to.deep.equal([userId]);
      expect(listCall?.args[0]).to.match(/WHERE user_id = \? ORDER BY updated_at DESC, id DESC/);
      expect(listCall?.args[1]).to.deep.equal([userId, 20, 0]);
    });

    it('skips the earlier pages', async () => {
      prepareList(12);

      const res = await request(app).get('/api/notes?page=3&limit=5').set('Cookie', cookie);

      expect((res.body as NoteListResponse).pagination).to.deep.equal({ page: 3, limit: 5, total: 12 });
      expect(db.query.secondCall.args[1]).to.deep.equal([userId, 5, 10]);
    });

    it('searches for % and _ as normal characters', async () => {
      prepareList(0);

      await request(app).get('/api/notes').query({ search: '100%_a' }).set('Cookie', cookie);

      const pattern = '%100\\%\\_a%';
      expect(db.query.firstCall.args[0]).to.match(/user_id = \? AND \(title LIKE \? OR content LIKE \?\)/);
      expect(db.query.firstCall.args[1]).to.deep.equal([userId, pattern, pattern]);
    });

    it('returns 400 for a bad limit', async () => {
      const res = await request(app).get('/api/notes?limit=500').set('Cookie', cookie);

      expect(res.status).to.equal(400);
      expect((res.body as ErrorResponse).message).to.equal('Limit must be 100 or less');
      expect(db.query.called).to.equal(false);
    });
  });

  describe('GET /api/notes/:id', () => {
    const selectNote = sinon.match(/FROM notes WHERE id = \? AND user_id = \?/);

    it('returns the note', async () => {
      db.execute.withArgs(selectNote, [7, userId]).resolves([[noteRow()], []]);

      const res = await request(app).get('/api/notes/7').set('Cookie', cookie);

      expect(res.status).to.equal(200);
      expect((res.body as NoteResponse).note.title).to.equal('Shopping');
    });

    it("returns 404 for a missing note or someone else's", async () => {
      db.execute.withArgs(selectNote, [8, userId]).resolves([[], []]);

      const res = await request(app).get('/api/notes/8').set('Cookie', cookie);

      expect(res.status).to.equal(404);
      expect((res.body as ErrorResponse).message).to.equal('Note not found');
    });

    it('returns 404 when the id is not a number', async () => {
      const res = await request(app).get('/api/notes/abc').set('Cookie', cookie);

      expect(res.status).to.equal(404);
    });
  });

  describe('POST /api/notes', () => {
    it('saves the note for the logged in user, with unsafe html removed', async () => {
      const insert = db.execute.withArgs(sinon.match(/^INSERT INTO notes/)).resolves([{ insertId: 7 }, []]);
      db.execute.withArgs(sinon.match(/FROM notes WHERE id/), [7, userId]).resolves([[noteRow()], []]);

      const res = await request(app)
        .post('/api/notes')
        .set('Cookie', cookie)
        .send({ title: ' Shopping ', content: '<p>Milk</p><script>steal()</script>', user_id: 99 });

      expect(res.status).to.equal(201);
      expect((res.body as NoteResponse).note.id).to.equal(7);
      expect(insert.firstCall.args[1]).to.deep.equal([userId, 'Shopping', '<p>Milk</p>']);
    });

    it('returns 400 without a title', async () => {
      const res = await request(app).post('/api/notes').set('Cookie', cookie).send({ content: '<p>Milk</p>' });

      expect(res.status).to.equal(400);
      expect((res.body as ErrorResponse).message).to.equal('Title is required');
    });

    it('returns 400 when the cleaned html gets too long, and saves nothing', async () => {
      // every link gets target and rel added, so this grows from 70,000 to 154,000 characters
      const content = '<a href="https://example.com">x</a>'.repeat(2000);

      const res = await request(app).post('/api/notes').set('Cookie', cookie).send({ title: 'Links', content });

      expect(res.status).to.equal(400);
      expect((res.body as ErrorResponse).message).to.equal('Note is too long');
      expect(db.execute.calledWith(sinon.match(/^INSERT INTO notes/))).to.equal(false);
    });

    it('returns 500 with a general message when saving fails', async () => {
      db.execute.withArgs(sinon.match(/^INSERT INTO notes/)).rejects(new Error('disk full'));

      const res = await request(app).post('/api/notes').set('Cookie', cookie).send({ title: 'a', content: '' });

      expect(res.status).to.equal(500);
      expect((res.body as ErrorResponse).message).to.equal('Something went wrong, please try again later');
    });
  });

  describe('PUT /api/notes/:id', () => {
    const updateSql = sinon.match(/^UPDATE notes SET title = \?, content = \?, version = LAST_INSERT_ID\(version \+ 1\) WHERE id = \? AND user_id = \?/);

    it('updates the note and cleans the html again', async () => {
      const update = db.execute.withArgs(updateSql).resolves([{ affectedRows: 1, insertId: 2 }, []]);
      db.execute
        .withArgs(sinon.match(/FROM notes WHERE id/), [7, userId])
        .resolves([[noteRow({ title: 'New title' })], []]);

      const res = await request(app)
        .put('/api/notes/7')
        .set('Cookie', cookie)
        .send({ title: 'New title', content: '<p onclick="steal()">Eggs</p>' });

      expect(res.status).to.equal(200);
      expect((res.body as NoteResponse).note.title).to.equal('New title');
      expect(update.firstCall.args[1]).to.deep.equal(['New title', '<p>Eggs</p>', 7, userId]);
    });

    it('accepts a saved note sent back unchanged', async () => {
      // what the api returned for a long note with many links, already cleaned once
      const saved = sanitizeNoteHtml('<a href="https://example.com">x</a>'.repeat(1200));
      const update = db.execute.withArgs(updateSql).resolves([{ affectedRows: 1, insertId: 2 }, []]);
      db.execute.withArgs(sinon.match(/FROM notes WHERE id/), [7, userId]).resolves([[noteRow()], []]);

      const res = await request(app).put('/api/notes/7').set('Cookie', cookie).send({ title: 'Links', content: saved });

      expect(res.status).to.equal(200);
      expect(update.firstCall.args[1]).to.deep.equal(['Links', saved, 7, userId]);
    });

    it("returns 404 for a missing note or someone else's", async () => {
      db.execute.withArgs(updateSql).resolves([{ affectedRows: 0 }, []]);

      const res = await request(app).put('/api/notes/8').set('Cookie', cookie).send({ title: 'a', content: '' });

      expect(res.status).to.equal(404);
    });

    it('only saves over the version the edit started from', async () => {
      const update = db.execute.withArgs(updateSql).resolves([{ affectedRows: 1, insertId: 4 }, []]);
      db.execute.withArgs(sinon.match(/FROM notes WHERE id/), [7, userId]).resolves([[noteRow({ version: 4 })], []]);

      const res = await request(app)
        .put('/api/notes/7')
        .set('Cookie', cookie)
        .send({ title: 'a', content: '', version: 3 });

      expect(res.status).to.equal(200);
      expect(update.firstCall.args[0]).to.match(/AND version = \?$/);
      expect(update.firstCall.args[1]).to.deep.equal(['a', '', 7, userId, 3]);
      expect((res.body as NoteResponse).note.version).to.equal(4);
    });

    it('answers with what this save wrote, even if another save landed right after it', async () => {
      db.execute.withArgs(updateSql).resolves([{ affectedRows: 1, insertId: 4 }, []]);
      // the read after the update already sees the other tab's save
      db.execute
        .withArgs(sinon.match(/FROM notes WHERE id/), [7, userId])
        .resolves([[noteRow({ title: 'Other tab', content: '<p>theirs</p>', version: 5 })], []]);

      const res = await request(app)
        .put('/api/notes/7')
        .set('Cookie', cookie)
        .send({ title: 'Mine', content: '<p>mine</p>', version: 3 });

      expect(res.status).to.equal(200);
      expect((res.body as NoteResponse).note).to.include({ title: 'Mine', content: '<p>mine</p>', version: 4 });
    });

    it('returns 409 when the note was saved somewhere else in the meantime', async () => {
      db.execute.withArgs(updateSql).resolves([{ affectedRows: 0 }, []]);
      db.execute.withArgs(sinon.match(/FROM notes WHERE id/), [7, userId]).resolves([[noteRow({ version: 5 })], []]);

      const res = await request(app)
        .put('/api/notes/7')
        .set('Cookie', cookie)
        .send({ title: 'a', content: '', version: 3 });

      expect(res.status).to.equal(409);
      expect((res.body as ErrorResponse).message).to.match(/changed in another tab/);
    });
  });

  it('returns 409 when the tab shows a different account than the cookie', async () => {
    const res = await request(app).get('/api/notes').set('Cookie', cookie).set('X-User-Id', '2');

    expect(res.status).to.equal(409);
    expect((res.body as ErrorResponse).message).to.match(/someone else in another tab/);
  });

  describe('PATCH /api/notes/:id/star', () => {
    const starSql = sinon.match(/^UPDATE notes SET starred = \?, updated_at = updated_at WHERE id = \? AND user_id = \?$/);

    it('stars the note without changing its version or edited time', async () => {
      const star = db.execute.withArgs(starSql).resolves([{ affectedRows: 1 }, []]);
      db.execute.withArgs(sinon.match(/FROM notes WHERE id/), [7, userId]).resolves([[noteRow({ starred: 1 })], []]);

      const res = await request(app).patch('/api/notes/7/star').set('Cookie', cookie).send({ starred: true });

      expect(res.status).to.equal(200);
      expect((res.body as NoteResponse).note.starred).to.equal(true);
      expect(star.firstCall.args[1]).to.deep.equal([true, 7, userId]);
    });

    it('needs true or false', async () => {
      const res = await request(app).patch('/api/notes/7/star').set('Cookie', cookie).send({ starred: 'yes' });

      expect(res.status).to.equal(400);
    });

    it("returns 404 for a missing note or someone else's", async () => {
      db.execute.withArgs(starSql).resolves([{ affectedRows: 0 }, []]);

      const res = await request(app).patch('/api/notes/8/star').set('Cookie', cookie).send({ starred: true });

      expect(res.status).to.equal(404);
    });
  });

  describe('DELETE /api/notes/:id', () => {
    const deleteSql = sinon.match(/^DELETE FROM notes WHERE id = \? AND user_id = \?$/);

    it('deletes the note', async () => {
      const remove = db.execute.withArgs(deleteSql).resolves([{ affectedRows: 1 }, []]);

      const res = await request(app).delete('/api/notes/7').set('Cookie', cookie);

      expect(res.status).to.equal(204);
      expect(remove.firstCall.args[1]).to.deep.equal([7, userId]);
    });

    it("returns 404 for a missing note or someone else's", async () => {
      db.execute.withArgs(deleteSql).resolves([{ affectedRows: 0 }, []]);

      const res = await request(app).delete('/api/notes/8').set('Cookie', cookie);

      expect(res.status).to.equal(404);
    });
  });
});
