import sanitizeHtml from 'sanitize-html';

// note content is html from the rich text editor and gets shown to the user again later.
// anything not on this list (script tags, onclick attributes, javascript: links...) is removed,
// so a note can't run code in the browser (stored XSS)
const options: sanitizeHtml.IOptions = {
  allowedTags: [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's',
    'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a',
  ],
  allowedAttributes: {
    a: ['href', 'target', 'rel'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  transformTags: {
    // links open in a new tab without giving that page access to ours
    a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
  },
};

export function sanitizeNoteHtml(html: string): string {
  return sanitizeHtml(html, options);
}
