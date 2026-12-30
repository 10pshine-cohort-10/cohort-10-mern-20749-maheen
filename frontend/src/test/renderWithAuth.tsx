import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { AuthContext, type AuthContextValue } from '../context/authContext';
import { OtherPage } from './OtherPage';

// a fake logged in state, so a page can be tested without the real backend
export function fakeAuth(overrides: Partial<AuthContextValue> = {}): AuthContextValue {
  return {
    user: null,
    status: 'ready',
    retry: jest.fn(),
    login: jest.fn().mockResolvedValue(undefined),
    signup: jest.fn().mockResolvedValue(undefined),
    logout: jest.fn().mockResolvedValue(undefined),
    updateName: jest.fn().mockResolvedValue(undefined),
    changePassword: jest.fn().mockResolvedValue(undefined),
    forgetUser: jest.fn(),
    ...overrides,
  };
}

export function renderWithAuth(ui: ReactNode, { auth = fakeAuth(), path = '/' } = {}) {
  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={path.split('?')[0]} element={ui} />
          <Route path="*" element={<OtherPage />} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>
  );
  return auth;
}
