import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/client';
import { fakeAuth, renderWithAuth } from '../test/renderWithAuth';
import { ProfilePage } from './ProfilePage';

const user = { id: 1, name: 'Maheen', email: 'maheen@example.com', createdAt: '2026-11-01T10:00:00Z' };

describe('ProfilePage', () => {
  it('shows who is logged in', () => {
    renderWithAuth(<ProfilePage />, { path: '/profile', auth: fakeAuth({ user }) });

    expect(screen.getByRole('heading', { name: 'Maheen' })).toBeInTheDocument();
    expect(screen.getByText(/maheen@example\.com/)).toBeInTheDocument();
  });

  it('saves a new name', async () => {
    const auth = renderWithAuth(<ProfilePage />, { path: '/profile', auth: fakeAuth({ user }) });
    const field = screen.getByLabelText('Name');

    expect(screen.getByRole('button', { name: 'Save name' })).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, ' Maheen F ');
    await userEvent.click(screen.getByRole('button', { name: 'Save name' }));

    expect(auth.updateName).toHaveBeenCalledWith('Maheen F');
    expect(await screen.findByText('Name saved.')).toBeInTheDocument();
  });

  it('checks the new password before sending it', async () => {
    const auth = renderWithAuth(<ProfilePage />, { path: '/profile', auth: fakeAuth({ user }) });

    await userEvent.type(screen.getByLabelText('Current password'), 'old-password');
    await userEvent.type(screen.getByLabelText('New password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it('shows the error when the current password is wrong', async () => {
    const changePassword = jest.fn().mockRejectedValue(new ApiError('Your current password is not right', 400));
    renderWithAuth(<ProfilePage />, { path: '/profile', auth: fakeAuth({ user, changePassword }) });

    await userEvent.type(screen.getByLabelText('Current password'), 'old-password');
    await userEvent.type(screen.getByLabelText('New password'), 'a-new-password');
    await userEvent.click(screen.getByRole('button', { name: 'Change password' }));

    expect(changePassword).toHaveBeenCalledWith('old-password', 'a-new-password');
    expect(await screen.findByRole('alert')).toHaveTextContent('Your current password is not right');
  });
});

jest.mock('../api/notes', () => ({
  listNotes: jest.fn().mockResolvedValue({
    notes: [{ id: 1, title: 'Trip', content: '<p>pack</p>', version: 1, starred: false, createdAt: '', updatedAt: '' }],
    total: 1,
  }),
}));
jest.mock('../utils/exportNote', () => ({
  ...jest.requireActual('../utils/exportNote'),
  downloadText: jest.fn(),
}));

describe('ProfilePage download', () => {
  it('downloads every note as one markdown file', async () => {
    const { downloadText } = jest.requireMock('../utils/exportNote');
    renderWithAuth(<ProfilePage />, { path: '/profile', auth: fakeAuth({ user }) });

    await userEvent.click(screen.getByRole('button', { name: 'Download all notes' }));

    expect(await screen.findByText('Downloaded 1 note.')).toBeInTheDocument();
    expect(downloadText).toHaveBeenCalledWith('my-notes.md', '# Trip\n\npack\n', 'text/markdown');
  });
});
