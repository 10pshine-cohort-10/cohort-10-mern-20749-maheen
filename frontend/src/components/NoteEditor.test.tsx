import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Note } from '../types/note';
import { NoteEditor } from './NoteEditor';

const note: Note = { id: 3, title: 'Trip', content: '<p>pack bags</p>', version: 1, starred: false, createdAt: '', updatedAt: '2025-05-05T10:00:00Z' };

function renderEditor(props: Partial<Parameters<typeof NoteEditor>[0]> = {}) {
  const handlers = {
    onChange: jest.fn(),
    onRetry: jest.fn(),
    onKeepMine: jest.fn(),
    onReload: jest.fn(),
    onDelete: jest.fn().mockResolvedValue(undefined),
    onClose: jest.fn(),
    onStar: jest.fn(),
  };
  render(<NoteEditor note={note} status="saved" isNew={false} starred={false} {...handlers} {...props} />);
  return handlers;
}

describe('NoteEditor', () => {
  // jsdom has no editing commands, the real ones are tried in the browser
  beforeAll(() => {
    document.execCommand = jest.fn(() => true);
    document.queryCommandState = jest.fn(() => false);
    document.queryCommandValue = jest.fn(() => '');
  });

  it('shows the note and sends title changes up with the body', async () => {
    const { onChange } = renderEditor();

    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveTextContent('pack bags');
    await userEvent.type(screen.getByRole('textbox', { name: 'Title' }), '!');
    expect(onChange).toHaveBeenLastCalledWith({ ...note, title: 'Trip!' });
  });

  it('shows a retry button after a failed save', async () => {
    const { onRetry } = renderEditor({ status: 'error' });

    await userEvent.click(screen.getByRole('button', { name: "Couldn't save. Retry" }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('asks before deleting', async () => {
    const { onDelete } = renderEditor();

    await userEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    expect(screen.getByText('Delete this note?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDelete).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onDelete).toHaveBeenCalled();
  });

  it('says so when the delete fails', async () => {
    renderEditor({ onDelete: jest.fn().mockRejectedValue(new Error('down')) });

    await userEvent.click(screen.getByRole('button', { name: 'Delete note' }));
    await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't delete the note");
  });

  it('closes and stars from the top bar', async () => {
    const { onClose, onStar } = renderEditor();

    await userEvent.click(screen.getByRole('button', { name: 'Star note' }));
    await userEvent.click(screen.getByRole('button', { name: 'Close note' }));

    expect(onStar).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('turns a heading back into normal text', async () => {
    renderEditor();

    await userEvent.click(screen.getByRole('button', { name: 'Normal text' }));

    expect(document.execCommand).toHaveBeenCalledWith('formatBlock', false, 'p');
  });
});
