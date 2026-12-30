import type { User } from '../types/user';
import { apiRequest } from './client';

interface UserResponse {
  user: User;
}

interface MessageResponse {
  message: string;
}

export async function signup(name: string, email: string, password: string): Promise<User> {
  const data = await apiRequest<UserResponse>('/auth/signup', 'POST', { name, email, password });
  return data.user;
}

export async function login(email: string, password: string): Promise<User> {
  const data = await apiRequest<UserResponse>('/auth/login', 'POST', { email, password });
  return data.user;
}

export async function logout(): Promise<void> {
  await apiRequest<MessageResponse>('/auth/logout', 'POST');
}

export async function getCurrentUser(): Promise<User> {
  const data = await apiRequest<UserResponse>('/auth/me');
  return data.user;
}

export async function requestPasswordReset(email: string): Promise<string> {
  const data = await apiRequest<MessageResponse>('/auth/forgot-password', 'POST', { email });
  return data.message;
}

export async function resetPassword(token: string, password: string): Promise<string> {
  const data = await apiRequest<MessageResponse>('/auth/reset-password', 'POST', { token, password });
  return data.message;
}
