import { screen } from '@testing-library/react';
import { fakeAuth, renderWithAuth } from '../test/renderWithAuth';
import { RequireAuth } from './RequireAuth';

const page = (
  <RequireAuth>
    <p>my notes</p>
  </RequireAuth>
);

describe('RequireAuth', () => {
  it('shows the page to a logged in user', () => {
    const auth = fakeAuth({ user: { id: 1, name: 'Maheen', email: 'maheen@example.com', createdAt: '2026-12-01T10:00:00Z' } });
    renderWithAuth(page, { auth });
    expect(screen.getByText('my notes')).toBeInTheDocument();
  });

  it('sends everyone else to the login page', () => {
    renderWithAuth(page);
    expect(screen.getByText('moved to /login')).toBeInTheDocument();
  });

  it("doesn't send anyone away while the server can't be reached", () => {
    renderWithAuth(page, { auth: fakeAuth({ status: 'offline' }) });
    expect(screen.queryByText('moved to /login')).not.toBeInTheDocument();
    expect(screen.queryByText('my notes')).not.toBeInTheDocument();
  });
});
