import { fileName, htmlToMarkdown, noteToMarkdown, noteToText } from './exportNote';

describe('htmlToMarkdown', () => {
  it('turns headings, bold, italic and links into markdown', () => {
    const html = '<h1>Trip</h1><p>Pack <strong>shoes</strong> and <em>maps</em>, see <a href="https://x.test">this</a></p>';
    expect(htmlToMarkdown(html)).toBe('# Trip\n\nPack **shoes** and *maps*, see [this](https://x.test)');
  });

  it('keeps list items and their numbers', () => {
    expect(htmlToMarkdown('<ul><li>milk</li><li>eggs</li></ul><ol><li>one</li><li>two</li></ol>')).toBe(
      '- milk\n- eggs\n\n1. one\n2. two'
    );
  });

  it('keeps quotes and code blocks', () => {
    expect(htmlToMarkdown('<blockquote>be kind</blockquote><pre>npm test</pre>')).toBe(
      '> be kind\n\n```\nnpm test\n```'
    );
  });

  it('skips empty paragraphs', () => {
    expect(htmlToMarkdown('<p>a</p><p><br></p><p>b</p>')).toBe('a\n\nb');
  });
});

describe('noteToMarkdown and noteToText', () => {
  const note = { title: 'Groceries', content: '<p><strong>milk</strong></p><ul><li>eggs</li></ul>' };

  it('puts the title on top', () => {
    expect(noteToMarkdown(note)).toBe('# Groceries\n\n**milk**\n\n- eggs\n');
  });

  it('gives plain text without any marks', () => {
    expect(noteToText(note)).toBe('Groceries\n\nmilk\neggs\n');
  });
});

describe('fileName', () => {
  it('removes characters that are not allowed in file names', () => {
    expect(fileName('Plan: week 1/2?', 'md')).toBe('Plan week 1 2.md');
  });

  it('uses "note" when nothing is left', () => {
    expect(fileName('???', 'txt')).toBe('note.txt');
    expect(fileName('Ideas...', 'md')).toBe('Ideas.md');
  });
});
