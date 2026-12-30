import { noteColor } from './noteColor';

describe('noteColor', () => {
  it('keeps notes clear until they are starred', () => {
    expect(noteColor({ id: 4, starred: false })).toBe('clear');
  });

  it('gives a starred note the same color every time', () => {
    expect(noteColor({ id: 3, starred: true })).toBe('lilac');
    expect(noteColor({ id: 4, starred: true })).toBe('lime');
    expect(noteColor({ id: 5, starred: true })).toBe('dark');
    expect(noteColor({ id: 5, starred: true })).toBe('dark');
  });
});
