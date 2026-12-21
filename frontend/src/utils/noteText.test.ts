import { formatNoteDate, notePreview } from './noteText';

describe('notePreview', () => {
  it('gives plain text with a space between blocks', () => {
    expect(notePreview('<h1>Groceries</h1><ul><li>milk</li><li>eggs</li></ul>')).toBe('Groceries milk eggs');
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
    const text = formatNoteDate(new Date(2026, 11, 21, 10, 5).toISOString(), now);
    expect(text).toMatch(/10[:.]05/);
  });

  it('adds the year for a note from an older year', () => {
    expect(formatNoteDate(new Date(2025, 0, 3).toISOString(), now)).toMatch(/2025/);
  });
});
