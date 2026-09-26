import { apiRequest, refreshAccessToken, setAccessToken } from './client';
import type { AuthResponse, SessionUser } from './types';

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput extends LoginInput {
  displayName?: string;
}

export async function login(input: LoginInput): Promise<AuthResponse> {
  const response = await apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: input,
    auth: false,
  });
  setAccessToken(response.tokens.accessToken);
  return response;
}

export async function register(input: RegisterInput): Promise<AuthResponse> {
  const response = await apiRequest<AuthResponse>('/auth/register', {
    method: 'POST',
    body: input,
    auth: false,
  });
  setAccessToken(response.tokens.accessToken);
  return response;
}

/** Restores the session from the httpOnly refresh cookie, if one exists. */
export async function restoreSession(): Promise<SessionUser | null> {
  const token = await refreshAccessToken();
  if (!token) return null;
  try {
    return await apiRequest<SessionUser>('/auth/me', { retryOnUnauthorized: false });
  } catch {
    setAccessToken(null);
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<void>('/auth/logout', { method: 'POST', body: {} });
  } finally {
    setAccessToken(null);
  }
}
