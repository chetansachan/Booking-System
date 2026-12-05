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

/**
 * Restoring must never hold the UI hostage: a sleeping free-tier instance can
 * take a minute to boot, so we give up after a few seconds and fall back to the
 * guest experience instead of freezing on the boot splash.
 */
const RESTORE_DEADLINE_MS = 8000;

/** Restores the session from the httpOnly refresh cookie, if one exists. */
export async function restoreSession(): Promise<SessionUser | null> {
  const restore = (async () => {
    const token = await refreshAccessToken();
    if (!token) return null;
    try {
      return await apiRequest<SessionUser>('/auth/me', { retryOnUnauthorized: false });
    } catch {
      setAccessToken(null);
      return null;
    }
  })();

  const deadline = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), RESTORE_DEADLINE_MS);
  });

  return Promise.race([restore, deadline]);
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<void>('/auth/logout', { method: 'POST', body: {} });
  } finally {
    setAccessToken(null);
  }
}
