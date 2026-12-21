import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  createNoteHandler,
  deleteNoteHandler,
  getNoteHandler,
  listNotesHandler,
  starNoteHandler,
  updateNoteHandler,
} from '../controllers/noteController';
import { requireAuth } from '../middleware/requireAuth';
import { AppError } from '../utils/AppError';
import { validateBody } from '../middleware/validateBody';
import { noteBodySchema, starBodySchema } from '../validators/noteSchemas';

export const noteRouter: Router = Router();

// autosave sends a request about every second while typing, so this only stops floods
const notesLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 300,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  handler: (_req, _res, next) => {
    next(new AppError('Too many requests, please slow down for a minute', 429));
  },
});

// every notes route needs a logged in user
noteRouter.use(notesLimiter, requireAuth);

noteRouter.get('/', listNotesHandler);
noteRouter.post('/', validateBody(noteBodySchema), createNoteHandler);
noteRouter.get('/:id', getNoteHandler);
noteRouter.put('/:id', validateBody(noteBodySchema), updateNoteHandler);
noteRouter.patch('/:id/star', validateBody(starBodySchema), starNoteHandler);
noteRouter.delete('/:id', deleteNoteHandler);
