import { formatNoteDate, notePreview } from './noteText';

describe('notePreview', () => {
  it('gives plain text with a space between blocks', () => {
    expect(notePreview('<h1>Groceries</h1><ul><li>milk</li><li>eggs</li></ul>')).toBe('Groceries milk eggs');
  });

  it('keeps a space before a block that follows inline text', () => {
    expect(notePreview('<strong>Intro</strong><p>Body</p>')).toBe('Intro Body');
  });

  it('gives an empty string for an empty note', () => {
    expect(notePreview('')).toBe('');
    expect(notePreview('<p><br></p>')).toBe('');
  });
});

describe('formatNoteDate', () => {
  const now = new Date(2026, 11, 21, 15, 0);

  it('says Yesterday for a note edited yesterday', () => {
    expect(formatNoteDate(new Date(2026, 11, 20, 9, 30).toISOString(), now)).toBe('Yesterday');
  });

  it('shows only the time for a note edited today', () => {
    const date = new Date(2026, 11, 21, 10, 5);
    // built with the same locale as the app, so the test passes in any language
    const expected = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
    expect(formatNoteDate(date.toISOString(), now)).toBe(expected);
  });

  it('adds the year for a note from an older year', () => {
    const date = new Date(2025, 0, 3);
    const expected = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
    expect(formatNoteDate(date.toISOString(), now)).toBe(expected);
  });
});
