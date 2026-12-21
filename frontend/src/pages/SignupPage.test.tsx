import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithAuth } from '../test/renderWithAuth';
import { SignupPage } from './SignupPage';

describe('SignupPage', () => {
  it("won't send a password that is too short", async () => {
    const auth = renderWithAuth(<SignupPage />, { path: '/signup' });

    await userEvent.type(screen.getByLabelText('Name'), 'Maheen');
    await userEvent.type(screen.getByLabelText('Email'), 'maheen@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(screen.getByText('Use at least 8 characters')).toBeInTheDocument();
    expect(auth.signup).not.toHaveBeenCalled();
  });

  it('creates the account with a trimmed name and email', async () => {
    const auth = renderWithAuth(<SignupPage />, { path: '/signup' });

    await userEvent.type(screen.getByLabelText('Name'), '  Maheen ');
    await userEvent.type(screen.getByLabelText('Email'), 'maheen@example.com ');
    await userEvent.type(screen.getByLabelText('Password'), 'long-enough');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(auth.signup).toHaveBeenCalledWith('Maheen', 'maheen@example.com', 'long-enough');
    expect(await screen.findByText('moved to /')).toBeInTheDocument();
  });
});
