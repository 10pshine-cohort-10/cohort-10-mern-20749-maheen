import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  changePasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  signupHandler,
  updateMeHandler,
} from '../controllers/authController';
import { forgotPasswordHandler, resetPasswordHandler } from '../controllers/passwordResetController';
import { requireAuth } from '../middleware/requireAuth';
import { validateBody } from '../middleware/validateBody';
import { AppError } from '../utils/AppError';
import { changePasswordSchema, loginSchema, signupSchema, updateProfileSchema } from '../validators/authSchemas';
import { forgotPasswordSchema, resetPasswordSchema } from '../validators/passwordResetSchemas';

function createLimiter(limit: number, windowMinutes: number) {
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    handler: (_req, _res, next) => {
      next(new AppError('Too many attempts, please try again in a few minutes', 429));
    },
  });
}

// slows down password guessing: 10 attempts per 15 minutes per IP
const authLimiter = createLimiter(10, 15);
// stricter, so nobody can flood someone's inbox with reset emails
const forgotLimiter = createLimiter(5, 15);
// separate counter, so asking for a couple of emails doesn't block the actual reset
const resetLimiter = createLimiter(10, 15);

export const authRouter: Router = Router();

authRouter.post('/signup', authLimiter, validateBody(signupSchema), signupHandler);
authRouter.post('/login', authLimiter, validateBody(loginSchema), loginHandler);
authRouter.post('/logout', logoutHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.patch('/me', requireAuth, validateBody(updateProfileSchema), updateMeHandler);
// same limit as login, it also checks a password
authRouter.post('/change-password', authLimiter, requireAuth, validateBody(changePasswordSchema), changePasswordHandler);

authRouter.post('/forgot-password', forgotLimiter, validateBody(forgotPasswordSchema), forgotPasswordHandler);
authRouter.post('/reset-password', resetLimiter, validateBody(resetPasswordSchema), resetPasswordHandler);
