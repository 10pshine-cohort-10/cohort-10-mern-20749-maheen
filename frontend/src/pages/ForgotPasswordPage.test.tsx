import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { requestPasswordReset } from '../api/auth';
import { renderWithAuth } from '../test/renderWithAuth';
import { ForgotPasswordPage } from './ForgotPasswordPage';

jest.mock('../api/auth');
const resetMock = jest.mocked(requestPasswordReset);

describe('ForgotPasswordPage', () => {
  it('sends the link and says it was sent', async () => {
    resetMock.mockResolvedValue('If that email is registered, a reset link is on its way');
    renderWithAuth(<ForgotPasswordPage />, { path: '/forgot-password' });

    await userEvent.type(screen.getByLabelText('Email'), 'maheen@example.com');
    await userEvent.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(resetMock).toHaveBeenCalledWith('maheen@example.com');
    expect(await screen.findByRole('status')).toHaveTextContent(/reset link is on its way/);
  });
});
