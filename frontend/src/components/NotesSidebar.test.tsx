import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fakeAuth, renderWithAuth } from '../test/renderWithAuth';
import type { Note } from '../types/note';
import { NotesSidebar } from './NotesSidebar';

const notes: Note[] = [
  { id: 1, title: 'Groceries', content: '<p>milk</p><p>eggs</p>', version: 1, starred: false, createdAt: '', updatedAt: '2025-03-02T10:00:00Z' },
  { id: 2, title: 'Empty one', content: '', version: 1, starred: false, createdAt: '', updatedAt: '2025-03-01T10:00:00Z' },
];

function renderSidebar(props: Partial<Parameters<typeof NotesSidebar>[0]> = {}) {
  const handlers = {
    onSearchChange: jest.fn(),
    onCreate: jest.fn(),
    onRetry: jest.fn(),
    onShowMore: jest.fn(),
    onSaveAll: jest.fn().mockResolvedValue(true),
    onLoggingOut: jest.fn(),
  };
  const auth = fakeAuth({ user: { id: 1, name: 'Maheen', email: 'maheen@example.com', createdAt: '' } });
  renderWithAuth(
    <NotesSidebar
      notes={notes}
      total={notes.length}
      hasMore={false}
      loading={false}
      loadError={null}
      selectedId={1}
      search=""
      creating={false}
      loggingOut={false}
      createError={null}
      saveFailed={false}
      {...handlers}
      {...props}
    />,
    { auth }
  );
  return { ...handlers, auth };
}

describe('NotesSidebar', () => {
  it('lists the notes with a short preview and marks the open one', () => {
    renderSidebar();

    expect(screen.getByRole('link', { name: /Groceries/ })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('milk eggs')).toBeInTheDocument();
    expect(screen.getByText('No additional text')).toBeInTheDocument();
  });

  it('tells the user to open a note that was changed in another tab', () => {
    renderSidebar({ saveConflict: true });
    expect(screen.getByRole('alert')).toHaveTextContent(/changed in another tab/);
  });

  it('says when a search finds nothing', () => {
    renderSidebar({ notes: [], search: 'zzz' });
    expect(screen.getByText('No notes match “zzz”.')).toBeInTheDocument();
  });

  it('passes search text and new note clicks up', async () => {
    const { onSearchChange, onCreate } = renderSidebar();

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search notes' }), 'a');
    expect(onSearchChange).toHaveBeenCalledWith('a');

    await userEvent.click(screen.getByRole('button', { name: 'New note' }));
    expect(onCreate).toHaveBeenCalled();
  });

  it('shows a button for older notes only when there are more', async () => {
    const { onShowMore } = renderSidebar({ hasMore: true });

    await userEvent.click(screen.getByRole('button', { name: 'Show older notes' }));
    expect(onShowMore).toHaveBeenCalled();
  });

  it('shows the load error with a retry', async () => {
    const { onRetry } = renderSidebar({ loadError: "Can't reach the server." });

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });

  it('saves everything before logging out', async () => {
    const { onSaveAll, auth } = renderSidebar();

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(onSaveAll).toHaveBeenCalled();
    expect(auth.logout).toHaveBeenCalled();
  });

  it("asks first when the last changes couldn't be saved", async () => {
    const { auth } = renderSidebar({ onSaveAll: jest.fn().mockResolvedValue(false) });

    await userEvent.click(screen.getByRole('button', { name: 'Log out' }));
    expect(await screen.findByText(/aren't saved yet/)).toBeInTheDocument();
    expect(auth.logout).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Log out anyway' }));
    expect(auth.logout).toHaveBeenCalled();
  });
});
