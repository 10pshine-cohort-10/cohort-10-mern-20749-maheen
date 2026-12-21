import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { NoteColor } from '../utils/noteColor';
import styles from './NoteModal.module.css';

interface NoteModalProps {
  label: string;
  color: NoteColor;
  style?: CSSProperties;
  onClose: () => void;
  children: ReactNode;
}

// the open note floats over the tiles. a click outside it or escape closes it,
// and closing saves what is left because the page leaves the note
export function NoteModal({ label, color, style, onClose, children }: NoteModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    // focus the popup so escape and tab work at once, unless something inside already took it
    if (!panelRef.current?.contains(document.activeElement)) panelRef.current?.focus();

    function handleKey(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return;
      // escape first closes an open menu inside the note
      if (panelRef.current?.querySelector('[aria-expanded="true"]')) return;
      close.current();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, []);

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className={`${styles.panel} ${styles[color]}`}
        style={style}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        {children}
      </div>
    </div>
  );
}
