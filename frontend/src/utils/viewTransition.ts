import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';

// runs a screen change inside a view transition, so a tile can grow into the open note.
// browsers without it, or people who turned motion off, just get the change
export function withTransition(change: () => void): void {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduced) {
    change();
    return;
  }
  document.startViewTransition(() => flushSync(change));
}

// for links: a normal click animates, ctrl or middle click still opens a new tab
export function transitionClick(event: MouseEvent<HTMLAnchorElement>, go: () => void): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  withTransition(go);
}
