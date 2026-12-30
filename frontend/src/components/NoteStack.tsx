import styles from './NoteStack.module.css';

interface SampleNote {
  title: string;
  lines: string[];
  time: string;
}

// a few made up notes, so the sign in screen shows what the app is for
const SAMPLE_NOTES: SampleNote[] = [
  { title: 'Sunday', lines: ['Call Ammi', 'Return library books', 'Iron the blue shirt'], time: 'Yesterday' },
  { title: 'Thesis outline', lines: ['1. Why caching matters', '2. What we measured', '3. What changed'], time: '10:42' },
  { title: 'Groceries', lines: ['Milk, eggs, the good bread', 'Chai patti', 'Something sweet'], time: '9:15' },
];

export function NoteStack() {
  return (
    <div className={styles.stack} aria-hidden="true">
      {SAMPLE_NOTES.map((note) => (
        <article key={note.title} className={styles.note}>
          <header className={styles.header}>
            <h3 className={styles.title}>{note.title}</h3>
            <span className={styles.time}>{note.time}</span>
          </header>
          {note.lines.map((line) => (
            <p key={line} className={styles.line}>
              <span>{line}</span>
            </p>
          ))}
        </article>
      ))}
    </div>
  );
}
