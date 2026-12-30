import type { User } from '../types/user';
import { apiRequest } from './client';

interface UserResponse {
  user: User;
}

interface MessageResponse {
  message: string;
}

export function signup(name: string, email: string, password: string): Promise<User> {
  return apiRequest<UserResponse>('/auth/signup', 'POST', { name, email, password }).then((data) => data.user);
}

export function login(email: string, password: string): Promise<User> {
  return apiRequest<UserResponse>('/auth/login', 'POST', { email, password }).then((data) => data.user);
}

export function logout(): Promise<void> {
  return apiRequest<MessageResponse>('/auth/logout', 'POST').then(() => undefined);
}

export function getCurrentUser(): Promise<User> {
  return apiRequest<UserResponse>('/auth/me', 'GET', undefined, true).then((data) => data.user);
}

export function requestPasswordReset(email: string): Promise<string> {
  return apiRequest<MessageResponse>('/auth/forgot-password', 'POST', { email }).then((data) => data.message);
}

export function resetPassword(token: string, password: string): Promise<string> {
  return apiRequest<MessageResponse>('/auth/reset-password', 'POST', { token, password }).then((data) => data.message);
}

export function updateName(name: string): Promise<User> {
  return apiRequest<UserResponse>('/auth/me', 'PATCH', { name }).then((data) => data.user);
}

export function changePassword(currentPassword: string, newPassword: string): Promise<User> {
  return apiRequest<UserResponse>('/auth/change-password', 'POST', { currentPassword, newPassword }).then(
    (data) => data.user
  );
}
