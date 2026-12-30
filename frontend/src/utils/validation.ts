// quick checks before sending the form, so the user gets feedback right away.
// the backend checks everything again, these just match its rules

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD_LENGTH = 8;
// same limit as the backend. checked before the pattern, so a huge input can't make it slow
const MAX_EMAIL_LENGTH = 255;

export function emailError(email: string): string | null {
  const value = email.trim();
  if (!value) return 'Enter your email';
  if (value.length > MAX_EMAIL_LENGTH) return 'Email is too long';
  if (!EMAIL_PATTERN.test(value)) return 'Enter a valid email, like name@example.com';
  return null;
}

export function newPasswordError(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters`;
  // bcrypt on the backend only reads the first 72 bytes
  if (new TextEncoder().encode(password).length > 72) return 'Password is too long';
  return null;
}
