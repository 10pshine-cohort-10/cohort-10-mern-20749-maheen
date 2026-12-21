import type { Note } from '../types/note';

// turns the editor's html into markdown. the editor only makes a few tags (the same ones the
// backend keeps), so a small walk over them is enough and no converter package is needed
export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = [...doc.body.childNodes].map((node) => block(node)).filter((text) => text !== '');
  return blocks.join('\n\n').trim();
}

function block(node: Node): string {
  if (!(node instanceof Element)) return inline(node).trim();
  const tag = node.tagName.toLowerCase();
  switch (tag) {
    case 'h1':
      return `# ${inline(node).trim()}`;
    case 'h2':
      return `## ${inline(node).trim()}`;
    case 'h3':
      return `### ${inline(node).trim()}`;
    case 'blockquote':
      return inline(node)
        .trim()
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n');
    case 'pre':
      return `\`\`\`\n${node.textContent ?? ''}\n\`\`\``;
    case 'ul':
    case 'ol':
      return [...node.children]
        .map((item, index) => `${tag === 'ol' ? `${index + 1}.` : '-'} ${inline(item).trim()}`)
        .join('\n');
    default:
      return inline(node).trim();
  }
}

function inline(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element)) return '';
  const inner = [...node.childNodes].map(inline).join('');
  switch (node.tagName.toLowerCase()) {
    case 'strong':
    case 'b':
      return inner.trim() ? `**${inner}**` : inner;
    case 'em':
    case 'i':
      return inner.trim() ? `*${inner}*` : inner;
    case 's':
      return inner.trim() ? `~~${inner}~~` : inner;
    case 'code':
      return `\`${inner}\``;
    case 'a':
      return `[${inner}](${node.getAttribute('href') ?? ''})`;
    case 'br':
      return '\n';
    default:
      // u has no markdown, so underlined text is kept as plain text
      return inner;
  }
}

export function noteToMarkdown(note: Pick<Note, 'title' | 'content'>): string {
  const body = htmlToMarkdown(note.content);
  return body ? `# ${note.title}\n\n${body}\n` : `# ${note.title}\n`;
}

export function noteToText(note: Pick<Note, 'title' | 'content'>): string {
  const doc = new DOMParser().parseFromString(note.content, 'text/html');
  doc.querySelectorAll('p, h1, h2, h3, li, blockquote, pre').forEach((el) => el.append('\n'));
  doc.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  const body = (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
  return body ? `${note.title}\n\n${body}\n` : `${note.title}\n`;
}

// a file name that works on every system, from the note title
export function fileName(title: string, extension: string): string {
  const base = title
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80)
    // windows doesn't allow a name that ends in a dot or a space
    .replace(/[. ]+$/, '');
  return `${base || 'note'}.${extension}`;
}

// saves text as a file, using a temporary link the browser downloads from
export function downloadText(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: `${type};charset=utf-8` }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // some browsers start the download a moment after the click, so the file is freed a bit later
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
