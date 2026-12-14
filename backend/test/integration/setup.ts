// set before .env is loaded, so these win over the values in it.
// the database settings do come from .env, because these tests need a real database
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
