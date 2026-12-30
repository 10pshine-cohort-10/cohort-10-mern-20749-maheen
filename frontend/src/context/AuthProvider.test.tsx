import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as authApi from '../api/auth';
import { ApiError } from '../api/client';
import { useAuth } from '../hooks/useAuth';
import type { User } from '../types/user';
import { AuthProvider } from './AuthProvider';

jest.mock('../api/auth');
const api = jest.mocked(authApi);

const maheen: User = { id: 1, name: 'Maheen', email: 'maheen@example.com', createdAt: '2026-12-01T10:00:00Z' };

// shows what the provider knows, with buttons for the actions
function Probe() {
  const { user, status, login, logout } = useAuth();
  return (
    <div>
      <p>status: {status}</p>
      <p>user: {user?.name ?? 'nobody'}</p>
      <button type="button" onClick={() => void login('maheen@example.com', 'secret-pass')}>
        log in
      </button>
      <button type="button" onClick={() => void logout().catch(() => undefined)}>
        log out
      </button>
    </div>
  );
}

function renderProvider() {
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('knows the user when the login cookie is still good', async () => {
    api.getCurrentUser.mockResolvedValue(maheen);
    renderProvider();

    expect(screen.getByText('status: checking')).toBeInTheDocument();
    expect(await screen.findByText('user: Maheen')).toBeInTheDocument();
    expect(screen.getByText('status: ready')).toBeInTheDocument();
  });

  it('treats a 401 as logged out', async () => {
    api.getCurrentUser.mockRejectedValue(new ApiError('Please log in to continue', 401));
    renderProvider();

    expect(await screen.findByText('status: ready')).toBeInTheDocument();
    expect(screen.getByText('user: nobody')).toBeInTheDocument();
  });

  it("doesn't log anyone out when the server is down", async () => {
    api.getCurrentUser.mockRejectedValue(new ApiError("Can't reach the server.", 0));
    renderProvider();

    expect(await screen.findByText('status: offline')).toBeInTheDocument();
  });

  it('logs in and out', async () => {
    api.getCurrentUser.mockRejectedValue(new ApiError('Please log in to continue', 401));
    api.login.mockResolvedValue(maheen);
    api.logout.mockResolvedValue(undefined);
    renderProvider();
    await screen.findByText('status: ready');

    await userEvent.click(screen.getByRole('button', { name: 'log in' }));
    expect(await screen.findByText('user: Maheen')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'log out' }));
    expect(await screen.findByText('user: nobody')).toBeInTheDocument();
  });

  it('stays logged in when logout fails', async () => {
    api.getCurrentUser.mockResolvedValue(maheen);
    api.logout.mockRejectedValue(new ApiError("Can't reach the server.", 0));
    renderProvider();
    await screen.findByText('user: Maheen');

    await userEvent.click(screen.getByRole('button', { name: 'log out' }));
    expect(screen.getByText('user: Maheen')).toBeInTheDocument();
  });

  it('switches to the account another tab logged in with', async () => {
    api.getCurrentUser.mockResolvedValue(maheen);
    renderProvider();
    await screen.findByText('user: Maheen');

    api.getCurrentUser.mockResolvedValue({ ...maheen, id: 2, name: 'Sana' });
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    expect(await screen.findByText('user: Sana')).toBeInTheDocument();
  });
});
