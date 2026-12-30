import type { MouseEvent } from 'react';
import { flushSync } from 'react-dom';

// runs a screen change inside a view transition, so a tile can grow into the open note.
// browsers without it, or people who turned motion off, just get the change.
// the promise is done once the screen shows the change
export function withTransition(change: () => void): Promise<void> {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!document.startViewTransition || reduced) {
    change();
    return Promise.resolve();
  }
  return document.startViewTransition(() => flushSync(change)).updateCallbackDone;
}

// for links: a normal click animates, ctrl or middle click still opens a new tab
export function transitionClick(event: MouseEvent<HTMLAnchorElement>, go: () => void): void {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  void withTransition(go);
}
