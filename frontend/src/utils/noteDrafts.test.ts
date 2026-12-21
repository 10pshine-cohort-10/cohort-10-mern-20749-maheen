import { ApiError } from '../api/client';
import { deleteNote, updateNote } from '../api/notes';
import type { Note } from '../types/note';
import { createNoteDrafts, keepLeftOver, onLeftOver, takeLeftOver } from './noteDrafts';

jest.mock('../api/notes');
const updateMock = jest.mocked(updateNote);
const deleteMock = jest.mocked(deleteNote);

const note: Note = { id: 7, title: 'Plan', content: '<p>old</p>', version: 1, starred: false, createdAt: '', updatedAt: '' };

function setup() {
  const onStatus = jest.fn();
  const onSaved = jest.fn();
  const drafts = createNoteDrafts({ onStatus, onSaved });
  return { drafts, onStatus, onSaved };
}

describe('createNoteDrafts', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    updateMock.mockReset();
    deleteMock.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('saves once, 800ms after the last change', async () => {
    updateMock.mockImplementation((_id, body) => Promise.resolve({ ...note, ...body }));
    const { drafts, onSaved } = setup();

    drafts.change({ ...note, content: '<p>new</p>' });
    jest.advanceTimersByTime(500);
    drafts.change({ ...note, content: '<p>newer</p>' });
    jest.advanceTimersByTime(799);
    expect(updateMock).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(1);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledWith(7, { title: 'Plan', content: '<p>newer</p>', version: 1 });
    expect(onSaved).toHaveBeenCalled();
    expect(drafts.hasUnsaved()).toBe(false);
  });

  it('saves an empty title as Untitled', async () => {
    updateMock.mockResolvedValue(note);
    const { drafts } = setup();

    drafts.change({ ...note, title: '   ' });
    await drafts.finish(7);
    expect(updateMock).toHaveBeenCalledWith(7, { title: 'Untitled', content: '<p>old</p>', version: 1 });
  });

  it('keeps the text when saving fails, and saves it on retry', async () => {
    updateMock.mockRejectedValueOnce(new ApiError("Can't reach the server.", 0)).mockResolvedValue(note);
    const { drafts, onStatus } = setup();

    drafts.change({ ...note, content: '<p>keep me</p>' });
    await expect(drafts.finish(7)).resolves.toMatchObject({ content: '<p>keep me</p>' });
    expect(onStatus).toHaveBeenLastCalledWith(7, 'error');
    expect(drafts.hasUnsaved()).toBe(true);

    await expect(drafts.finish(7)).resolves.toBeNull();
    expect(updateMock).toHaveBeenLastCalledWith(7, { title: 'Plan', content: '<p>keep me</p>', version: 1 });
    expect(onStatus).toHaveBeenLastCalledWith(7, 'saved');
  });

  it('remembers why the backend refused a save, until the text changes', async () => {
    updateMock.mockRejectedValueOnce(new ApiError('Note is too long', 400));
    const { drafts } = setup();

    drafts.change({ ...note, content: '<p>very long</p>' });
    await drafts.finish(7);
    expect(drafts.problemFor(7)).toBe('Note is too long');

    drafts.change({ ...note, content: '<p>short</p>' });
    expect(drafts.problemFor(7)).toBeUndefined();
  });

  it('gives back the unsaved text, and keeps left over text per account', async () => {
    updateMock.mockRejectedValue(new ApiError('Log in again', 401));
    const { drafts } = setup();

    drafts.change({ ...note, content: '<p>not saved</p>' });
    await drafts.finishAll();
    keepLeftOver(1, drafts.unsavedNotes());

    expect(takeLeftOver(2)).toEqual([]);
    expect(takeLeftOver(1)).toEqual([{ ...note, content: '<p>not saved</p>' }]);
    expect(takeLeftOver(1)).toEqual([]);
  });

  it('adds left over text to what is kept and tells an open page about it', () => {
    const listener = jest.fn();
    const stop = onLeftOver(listener);

    keepLeftOver(3, [{ ...note, id: 1 }]);
    keepLeftOver(3, [{ ...note, id: 2 }]);
    stop();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(takeLeftOver(3).map((kept) => kept.id)).toEqual([1, 2]);
  });

  it('sends one request at a time and saves what was typed during it', async () => {
    let finishFirst: (value: Note) => void = () => undefined;
    updateMock
      .mockImplementationOnce(() => new Promise((resolve) => (finishFirst = resolve)))
      .mockImplementation((_id, body) => Promise.resolve({ ...note, ...body }));
    const { drafts } = setup();

    drafts.change({ ...note, content: '<p>one</p>' });
    const done = drafts.finish(7);
    drafts.change({ ...note, content: '<p>two</p>' });
    await jest.advanceTimersByTimeAsync(800);
    expect(updateMock).toHaveBeenCalledTimes(1);

    finishFirst(note);
    await expect(done).resolves.toBeNull();
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(updateMock).toHaveBeenLastCalledWith(7, { title: 'Plan', content: '<p>two</p>', version: 1 });
  });

  it('logout check: tells when something could not be saved', async () => {
    updateMock.mockRejectedValue(new ApiError('Server error', 500));
    const { drafts } = setup();

    drafts.change(note);
    await expect(drafts.finishAll()).resolves.toBe(false);
  });

  it('keeps the unsaved text when a delete fails and saves it after', async () => {
    deleteMock.mockRejectedValue(new ApiError('Note not found', 404));
    updateMock.mockResolvedValue(note);
    const { drafts } = setup();

    drafts.change({ ...note, content: '<p>still here</p>' });
    await expect(drafts.remove(7)).rejects.toThrow('Note not found');
    await jest.advanceTimersByTimeAsync(800);
    expect(updateMock).toHaveBeenCalledWith(7, { title: 'Plan', content: '<p>still here</p>', version: 1 });
  });

  it('sends only one delete when delete is pressed twice', async () => {
    deleteMock.mockResolvedValue(undefined);
    const { drafts } = setup();

    await Promise.all([drafts.remove(7), drafts.remove(7)]);
    expect(deleteMock).toHaveBeenCalledTimes(1);
    expect(drafts.hasUnsaved()).toBe(false);
  });
});

describe('createNoteDrafts conflicts', () => {
  beforeEach(() => {
    updateMock.mockReset();
  });

  it('sends the version the edit started from, then the saved one', async () => {
    updateMock.mockImplementation((_id, body) => Promise.resolve({ ...note, ...body, version: 2 }));
    const { drafts } = setup();

    drafts.change({ ...note, content: '<p>a</p>' });
    await drafts.finish(7);
    drafts.change({ ...note, content: '<p>b</p>' });
    await drafts.finish(7);

    expect(updateMock.mock.calls.map((call) => call[1].version)).toEqual([1, 2]);
  });

  it('stops and asks when another tab saved first, and can save over it', async () => {
    updateMock
      .mockRejectedValueOnce(new ApiError('This note was changed in another tab or device. Reload it.', 409))
      .mockResolvedValue(note);
    const { drafts, onStatus } = setup();

    drafts.change({ ...note, content: '<p>mine</p>' });
    await expect(drafts.finish(7)).resolves.not.toBeNull();
    expect(onStatus).toHaveBeenLastCalledWith(7, 'conflict');

    await expect(drafts.keepMine(7)).resolves.toBeNull();
    expect(updateMock).toHaveBeenLastCalledWith(7, { title: 'Plan', content: '<p>mine</p>', version: undefined });
  });
});
