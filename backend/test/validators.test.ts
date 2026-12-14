import { expect } from 'chai';
import type { ZodType } from 'zod';
import { loginSchema, signupSchema } from '../src/validators/authSchemas';
import { listNotesQuerySchema, noteBodySchema, noteIdSchema } from '../src/validators/noteSchemas';
import { resetPasswordSchema } from '../src/validators/passwordResetSchemas';

// the first error message, or null when the input is valid
function errorFor(schema: ZodType, input: unknown): string | null {
  const result = schema.safeParse(input);
  return result.success ? null : (result.error.issues[0]?.message ?? 'unknown error');
}

describe('signupSchema', () => {
  const valid = { name: 'Ayesha', email: 'ayesha@example.test', password: 'long-enough' };

  it('trims the name and cleans up the email', () => {
    const result = signupSchema.parse({ ...valid, name: '  Ayesha ', email: ' AYESHA@Example.test ' });
    expect(result.name).to.equal('Ayesha');
    expect(result.email).to.equal('ayesha@example.test');
  });

  it('rejects a bad email', () => {
    expect(errorFor(signupSchema, { ...valid, email: 'not-an-email' })).to.equal('Please enter a valid email');
  });

  it('needs at least 8 characters in the password', () => {
    expect(errorFor(signupSchema, { ...valid, password: '1234567' })).to.match(/at least 8/);
    expect(errorFor(signupSchema, { ...valid, password: '12345678' })).to.equal(null);
  });

  it('counts password length in bytes, because bcrypt cuts at 72 bytes', () => {
    expect(errorFor(signupSchema, { ...valid, password: 'a'.repeat(72) })).to.equal(null);
    expect(errorFor(signupSchema, { ...valid, password: 'a'.repeat(73) })).to.equal('Password is too long');
    // é is 2 bytes, so 40 of them is 80 bytes
    expect(errorFor(signupSchema, { ...valid, password: 'é'.repeat(40) })).to.equal('Password is too long');
  });
});

describe('loginSchema', () => {
  it('accepts a short password, since the signup rules do not apply to login', () => {
    expect(errorFor(loginSchema, { email: 'a@example.test', password: 'abc' })).to.equal(null);
  });

  it('needs a password', () => {
    expect(errorFor(loginSchema, { email: 'a@example.test' })).to.equal('Password is required');
  });
});

describe('resetPasswordSchema', () => {
  it('only accepts a token of 64 hex characters', () => {
    const password = 'long-enough';
    expect(errorFor(resetPasswordSchema, { token: 'a'.repeat(64), password })).to.equal(null);
    expect(errorFor(resetPasswordSchema, { token: 'abc', password })).to.match(/invalid or has expired/);
    expect(errorFor(resetPasswordSchema, { token: 'z'.repeat(64), password })).to.match(/invalid or has expired/);
  });
});

describe('noteBodySchema', () => {
  it('rejects a title that is only spaces', () => {
    expect(errorFor(noteBodySchema, { title: '   ', content: '' })).to.equal('Title is required');
  });

  it('allows a title of 200 characters but not 201', () => {
    expect(errorFor(noteBodySchema, { title: 'a'.repeat(200), content: '' })).to.equal(null);
    expect(errorFor(noteBodySchema, { title: 'a'.repeat(201), content: '' })).to.match(/200 characters/);
  });

  it('allows empty content', () => {
    expect(errorFor(noteBodySchema, { title: 'Ideas', content: '' })).to.equal(null);
  });
});

describe('listNotesQuerySchema', () => {
  it('uses the defaults when page and limit are missing or empty', () => {
    expect(listNotesQuerySchema.parse({})).to.deep.equal({ page: 1, limit: 20 });
    expect(listNotesQuerySchema.parse({ page: '', limit: '' })).to.deep.equal({ page: 1, limit: 20 });
  });

  it('turns text from the url into numbers', () => {
    expect(listNotesQuerySchema.parse({ page: '3', limit: '5' })).to.deep.equal({ page: 3, limit: 5 });
  });

  it('rejects values that are out of range or not numbers', () => {
    expect(errorFor(listNotesQuerySchema, { page: '0' })).to.equal('Page must be 1 or more');
    expect(errorFor(listNotesQuerySchema, { limit: '101' })).to.equal('Limit must be 100 or less');
    expect(errorFor(listNotesQuerySchema, { page: 'abc' })).to.equal('Page must be a number');
  });
});

describe('noteIdSchema', () => {
  it('only accepts positive whole numbers', () => {
    expect(noteIdSchema.parse('12')).to.equal(12);
    for (const bad of ['abc', '-1', '0', '1.5']) {
      expect(noteIdSchema.safeParse(bad).success, bad).to.equal(false);
    }
  });
});
