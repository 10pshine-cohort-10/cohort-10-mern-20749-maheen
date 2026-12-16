import { Router } from 'express';
import {
  createNoteHandler,
  deleteNoteHandler,
  getNoteHandler,
  listNotesHandler,
  updateNoteHandler,
} from '../controllers/noteController';
import { requireAuth } from '../middleware/requireAuth';
import { validateBody } from '../middleware/validateBody';
import { noteBodySchema } from '../validators/noteSchemas';

export const noteRouter: Router = Router();

// every notes route needs a logged in user
noteRouter.use(requireAuth);

noteRouter.get('/', listNotesHandler);
noteRouter.post('/', validateBody(noteBodySchema), createNoteHandler);
noteRouter.get('/:id', getNoteHandler);
noteRouter.put('/:id', validateBody(noteBodySchema), updateNoteHandler);
noteRouter.delete('/:id', deleteNoteHandler);
