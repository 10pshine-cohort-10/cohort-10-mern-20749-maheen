import { z } from 'zod';
import { email, password } from './authSchemas';

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  // the token from the email link: 32 random bytes written as 64 hex characters
  token: z
    .string({ error: 'This reset link is invalid or has expired' })
    .regex(/^[a-f0-9]{64}$/, 'This reset link is invalid or has expired'),
  // same rules as signup
  password,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
