import type { PoolConnection } from 'mysql2/promise';
import { expect } from 'chai';
import sinon from 'sinon';
import request from 'supertest';
import { app } from '../src/app';
import { pool } from '../src/config/db';
import type { ErrorResponse, HealthResponse } from './helpers/responses';

describe('app', () => {
  it('returns 404 as json for an unknown route, without repeating the query string', async () => {
    const res = await request(app).get('/api/nothing?token=secret');

    expect(res.status).to.equal(404);
    expect(res.body as ErrorResponse).to.deep.equal({ success: false, message: 'Route not found: GET /api/nothing' });
  });

  it('returns 400 for broken json, without repeating what was sent', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"password": "my-secret"');

    expect(res.status).to.equal(400);
    expect((res.body as ErrorResponse).message).to.equal('Malformed JSON in request body');
  });

  it('lets only our frontend read responses with cookies', async () => {
    const res = await request(app).get('/api/nothing').set('Origin', 'https://evil.example');

    expect(res.headers['access-control-allow-origin']).to.equal('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).to.equal('true');
  });
});

describe('GET /api/health', () => {
  it('says ok when the database answers, and gives the connection back', async () => {
    const connection = { ping: sinon.stub().resolves(), release: sinon.stub(), destroy: sinon.stub() };
    sinon.stub(pool, 'getConnection').resolves(connection as unknown as PoolConnection);

    const res = await request(app).get('/api/health');

    expect(res.status).to.equal(200);
    expect(res.body as HealthResponse).to.include({ status: 'ok', database: 'up' });
    expect(connection.release.calledOnce).to.equal(true);
  });

  it('returns 503 when the database is down', async () => {
    sinon.stub(pool, 'getConnection').rejects(new Error('connect ECONNREFUSED'));

    const res = await request(app).get('/api/health');

    expect(res.status).to.equal(503);
    expect(res.body as HealthResponse).to.include({ status: 'degraded', database: 'down' });
  });

  it('throws away a connection that fails the ping', async () => {
    const socket = { destroy: sinon.stub() };
    const connection = {
      ping: sinon.stub().rejects(new Error('lost connection')),
      release: sinon.stub(),
      destroy: sinon.stub(),
      connection: { stream: socket },
    };
    sinon.stub(pool, 'getConnection').resolves(connection as unknown as PoolConnection);

    const res = await request(app).get('/api/health');

    expect(res.status).to.equal(503);
    expect(connection.release.called).to.equal(false);
    expect(connection.destroy.calledOnce).to.equal(true);
    expect(socket.destroy.calledOnce).to.equal(true);
  });
});
