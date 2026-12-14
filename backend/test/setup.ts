import sinon from 'sinon';

// runs before any test file is loaded. these are fake values, so the tests don't need a .env
// file and can never reach a real database or email server
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_SECRET = 'only-used-in-tests-0123456789abcdef';
process.env.DB_HOST = '127.0.0.1';
process.env.DB_PORT = '1';
process.env.DB_USER = 'test';
process.env.DB_PASSWORD = 'test';
process.env.DB_NAME = 'test';
delete process.env.SMTP_HOST;

export const mochaHooks = {
  // put every stubbed function back, so one test can't affect the next
  afterEach(): void {
    sinon.restore();
  },
};
