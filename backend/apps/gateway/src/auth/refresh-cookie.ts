import type { Response } from 'express';

export const REFRESH_COOKIE = 'bp_refresh';

const THIRTY_DAYS_SECONDS = 30 * 24 * 60 * 60;

/**
 * Cross-origin deployments (web on one host, gateway on another) need
 * `SameSite=None; Secure`, otherwise the browser refuses to store the cookie
 * and every reload silently drops the session.
 */
const SAME_SITE = (process.env.COOKIE_SAMESITE ?? 'lax') as 'lax' | 'strict' | 'none';

/**
 * Reads a cookie without pulling in cookie-parser. The refresh token is the
 * only cookie this gateway consumes.
 */
export function readRefreshCookie(header: string | undefined): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    const name = part.slice(0, separator).trim();
    if (name !== REFRESH_COOKIE) continue;
    try {
      return decodeURIComponent(part.slice(separator + 1).trim());
    } catch {
      return undefined;
    }
  }
  return undefined;
}

export function setRefreshCookie(
  response: Response,
  token: string,
  expiresAt?: string,
): void {
  const maxAgeMs = expiresAt ? Date.parse(expiresAt) - Date.now() : THIRTY_DAYS_SECONDS * 1000;
  response.cookie(REFRESH_COOKIE, token, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: SAME_SITE,
    path: '/',
    maxAge: Number.isFinite(maxAgeMs) && maxAgeMs > 0 ? maxAgeMs : THIRTY_DAYS_SECONDS * 1000,
  });
}

export function clearRefreshCookie(response: Response): void {
  response.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === 'true',
    sameSite: SAME_SITE,
    path: '/',
  });
}
