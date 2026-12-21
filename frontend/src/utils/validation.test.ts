import { emailError, newPasswordError } from './validation';

describe('emailError', () => {
  it('asks for an email when the field is empty', () => {
    expect(emailError('   ')).toBe('Enter your email');
  });

  it('rejects an email without a domain', () => {
    expect(emailError('maheen@')).toMatch(/valid email/);
  });

  it('accepts a normal email, even with spaces around it', () => {
    expect(emailError('  maheen@example.com ')).toBeNull();
  });
});

describe('newPasswordError', () => {
  it('needs at least 8 characters', () => {
    expect(newPasswordError('short')).toBe('Use at least 8 characters');
  });

  it('accepts a password of 8 characters', () => {
    expect(newPasswordError('12345678')).toBeNull();
  });

  it('rejects a password longer than 72 bytes', () => {
    // each emoji is 4 bytes, so 19 of them are 76 bytes
    expect(newPasswordError('😀'.repeat(19))).toBe('Password is too long');
  });
});
