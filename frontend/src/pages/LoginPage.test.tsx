import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ApiError } from '../api/client';
import { fakeAuth, renderWithAuth } from '../test/renderWithAuth';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  it('checks the fields before sending anything', async () => {
    const auth = renderWithAuth(<LoginPage />, { path: '/login' });

    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.getByText('Enter your email')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('logs in and goes to the notes', async () => {
    const auth = renderWithAuth(<LoginPage />, { path: '/login' });

    await userEvent.type(screen.getByLabelText('Email'), ' maheen@example.com ');
    await userEvent.type(screen.getByLabelText('Password'), 'secret-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));

    expect(auth.login).toHaveBeenCalledWith('maheen@example.com', 'secret-pass');
    expect(await screen.findByText('moved to /')).toBeInTheDocument();
  });

  it('shows the error from the backend, and clears it on the next try', async () => {
    const login = jest.fn().mockRejectedValue(new ApiError('Invalid email or password', 401));
    renderWithAuth(<LoginPage />, { path: '/login', auth: fakeAuth({ login }) });

    await userEvent.type(screen.getByLabelText('Email'), 'maheen@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');

    await userEvent.clear(screen.getByLabelText('Email'));
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
