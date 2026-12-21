import { z } from 'zod';

// the longest note we save. the service checks it again after cleaning the html, see noteService
export const NOTE_CONTENT_MAX_LENGTH = 100_000;

export const noteBodySchema = z.object({
  title: z
    .string({ error: 'Title is required' })
    .trim()
    .min(1, 'Title is required')
    .max(200, 'Title must be 200 characters or less'),
  // html from the editor. an empty note is allowed
  content: z
    .string({ error: 'Content must be text' })
    .max(NOTE_CONTENT_MAX_LENGTH, 'Note is too long'),
  // the version the edit started from. when sent, the save fails if someone saved in between
  version: z.number({ error: 'Version must be a number' }).int().positive().optional(),
});

// "?page=" sends an empty string. treat it as if the param wasn't sent, so the default is used
const emptyToUndefined = (value: unknown): unknown => (value === '' ? undefined : value);

// query strings are always text, so numbers are converted with coerce
export const listNotesQuerySchema = z.object({
  search: z.string().trim().max(100, 'Search is too long').optional(),
  page: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ error: 'Page must be a number' })
      .int()
      .min(1, 'Page must be 1 or more')
      .default(1)
  ),
  limit: z.preprocess(
    emptyToUndefined,
    z.coerce
      .number({ error: 'Limit must be a number' })
      .int()
      .min(1, 'Limit must be 1 or more')
      .max(100, 'Limit must be 100 or less')
      .default(20)
  ),
});

export const noteIdSchema = z.coerce.number().int().positive();

export type NoteBody = z.infer<typeof noteBodySchema>;
export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;

export const starBodySchema = z.object({
  starred: z.boolean({ error: 'Starred must be true or false' }),
});

export type StarBody = z.infer<typeof starBodySchema>;
