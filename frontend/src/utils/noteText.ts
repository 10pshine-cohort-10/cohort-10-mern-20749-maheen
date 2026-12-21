// plain text from the note html, for the short preview in the list.
// DOMParser doesn't run scripts or load images, so this is safe for any html
export function notePreview(html: string): string {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  // put a space around blocks, otherwise "<p>one</p><p>two</p>" becomes "onetwo"
  doc.querySelectorAll('p, h1, h2, h3, li, blockquote, pre, br').forEach((el) => {
    el.before(' ');
    el.after(' ');
  });
  return (doc.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const yearFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// "10:42" for today, "Yesterday", "12 Dec" this year, "12 Dec 2025" before that
export function formatNoteDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday);
  startOfYesterday.setDate(startOfYesterday.getDate() - 1);

  if (date >= startOfToday) return timeFormat.format(date);
  if (date >= startOfYesterday) return 'Yesterday';
  if (date.getFullYear() === now.getFullYear()) return dayFormat.format(date);
  return yearFormat.format(date);
}
