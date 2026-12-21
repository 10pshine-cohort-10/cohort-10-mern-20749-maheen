import { useEffect, useRef, useState, type ClipboardEvent, type ReactNode, type RefObject } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './RichTextEditor.module.css';

interface RichTextEditorProps {
  // only read once, when the editor opens. after that the editor keeps its own html
  initialHtml: string;
  onChange: (html: string) => void;
  placeholder?: string;
  editableRef?: RefObject<HTMLDivElement | null>;
}

type Block = 'p' | 'h1' | 'h2' | 'blockquote' | 'pre';

interface ToolbarState {
  bold: boolean;
  italic: boolean;
  underline: boolean;
  block: string;
  bullets: boolean;
  numbers: boolean;
}

const EMPTY_STATE: ToolbarState = {
  bold: false,
  italic: false,
  underline: false,
  block: 'p',
  bullets: false,
  numbers: false,
};

// the browser's own editing (contentEditable + execCommand) gives us bold, lists, headings and links
// without an editor library. the backend cleans the html again before saving it
export function RichTextEditor({ initialHtml, onChange, placeholder = 'Start writing…', editableRef }: RichTextEditorProps) {
  const ownRef = useRef<HTMLDivElement>(null);
  const ref = editableRef ?? ownRef;
  const [state, setState] = useState<ToolbarState>(EMPTY_STATE);
  const [empty, setEmpty] = useState(() => isEmptyHtml(initialHtml));
  const startHtml = useRef(initialHtml);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // an empty note starts with one paragraph, otherwise the first line is typed as loose text
    el.innerHTML = isEmptyHtml(startHtml.current) ? '<p><br></p>' : startHtml.current;
    // new lines become <p> instead of <div>, the backend only keeps tags it knows
    document.execCommand('defaultParagraphSeparator', false, 'p');
  }, [ref]);

  // the toolbar shows what is on at the cursor, like bold or a heading
  useEffect(() => {
    function readState(): void {
      const selection = document.getSelection();
      if (!selection?.anchorNode || !ref.current?.contains(selection.anchorNode)) return;
      setState({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        underline: document.queryCommandState('underline'),
        block: document.queryCommandValue('formatBlock').toLowerCase() || 'p',
        bullets: document.queryCommandState('insertUnorderedList'),
        numbers: document.queryCommandState('insertOrderedList'),
      });
    }
    document.addEventListener('selectionchange', readState);
    return () => document.removeEventListener('selectionchange', readState);
  }, [ref]);

  function emit(): void {
    // after "select all + delete" the browser types loose text again, so put that line back in a paragraph
    if (ref.current?.firstChild?.nodeType === Node.TEXT_NODE) {
      document.execCommand('formatBlock', false, 'p');
    }
    const html = ref.current?.innerHTML ?? '';
    setEmpty(isEmptyHtml(html));
    onChange(html);
  }

  function run(command: string, value?: string): void {
    ref.current?.focus();
    document.execCommand(command, false, value);
    emit();
  }

  // clicking the same block button again turns it back into a normal paragraph
  function toggleBlock(block: Block): void {
    run('formatBlock', state.block === block ? 'p' : block);
  }

  // back to a plain paragraph: leaves lists too, and drops a heading, quote or code block
  function normalText(): void {
    if (state.bullets) run('insertUnorderedList');
    if (state.numbers) run('insertOrderedList');
    run('formatBlock', 'p');
  }

  function addLink(): void {
    const answer = window.prompt('Link address', 'https://');
    const url = answer?.trim();
    if (!url || url === 'https://') return;
    const withScheme = /^(https?:|mailto:)/i.test(url) ? url : `https://${url}`;
    run('createLink', withScheme);
  }

  // pasting from a website brings its fonts and colors along, so paste plain text only
  function handlePaste(event: ClipboardEvent<HTMLDivElement>): void {
    event.preventDefault();
    document.execCommand('insertText', false, event.clipboardData.getData('text/plain'));
    emit();
  }

  return (
    <div className={styles.wrap}>
      <div className={styles.toolbar} role="toolbar" aria-label="Formatting">
        <ToolButton label="Bold" active={state.bold} onClick={() => run('bold')}>
          <b>B</b>
        </ToolButton>
        <ToolButton label="Italic" active={state.italic} onClick={() => run('italic')}>
          <i className={styles.serif}>I</i>
        </ToolButton>
        <ToolButton label="Underline" active={state.underline} onClick={() => run('underline')}>
          <u>U</u>
        </ToolButton>
        <span className={styles.divider} />
        <ToolButton
          label="Normal text"
          active={state.block === 'p' && !state.bullets && !state.numbers}
          onClick={normalText}
        >
          <span className={styles.textTool}>Text</span>
        </ToolButton>
        <ToolButton label="Title" active={state.block === 'h1'} onClick={() => toggleBlock('h1')}>
          H1
        </ToolButton>
        <ToolButton label="Heading" active={state.block === 'h2'} onClick={() => toggleBlock('h2')}>
          H2
        </ToolButton>
        <span className={styles.divider} />
        <ToolButton label="Bulleted list" icon="list" active={state.bullets} onClick={() => run('insertUnorderedList')} />
        <ToolButton label="Numbered list" icon="numbers" active={state.numbers} onClick={() => run('insertOrderedList')} />
        <ToolButton label="Quote" icon="quote" active={state.block === 'blockquote'} onClick={() => toggleBlock('blockquote')} />
        <ToolButton label="Code" icon="code" active={state.block === 'pre'} onClick={() => toggleBlock('pre')} />
        <ToolButton label="Link" icon="link" active={false} onClick={addLink} />
      </div>

      <div
        ref={ref}
        className={styles.editable}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Note"
        data-empty={empty}
        data-placeholder={placeholder}
        onInput={emit}
        onPaste={handlePaste}
      />
    </div>
  );
}

interface ToolButtonProps {
  label: string;
  active: boolean;
  onClick: () => void;
  icon?: IconName;
  children?: ReactNode;
}

function ToolButton({ label, active, onClick, icon, children }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={styles.tool}
      aria-label={label}
      aria-pressed={active}
      title={label}
      // keep the text selected when the button is pressed, otherwise the command has nothing to change
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {icon ? <Icon name={icon} /> : children}
    </button>
  );
}

function isEmptyHtml(html: string): boolean {
  return html.replace(/<br\s*\/?>|<\/?p>|&nbsp;|\s/g, '') === '';
}
