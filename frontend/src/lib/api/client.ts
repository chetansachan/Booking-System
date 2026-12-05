import { AppError } from './errors';

const BASE_URL = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || '/api';
const SESSION_EXPIRED_EVENT = 'bp:session-expired';

let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;

/** True when the last refresh was cut short by the timeout, not rejected by the API. */
let refreshTimedOut = false;

/** Reads and clears the "refresh timed out" flag. */
export function consumeRefreshTimeout(): boolean {
  const timedOut = refreshTimedOut;
  refreshTimedOut = false;
  return timedOut;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  retryOnUnauthorized?: boolean;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

/**
 * Fetch wrapper with:
 * - in-memory bearer token,
 * - httpOnly refresh cookie via credentials: include,
 * - a single shared refresh request for concurrent 401s,
 * - typed AppError mapping.
 */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    auth = true,
    retryOnUnauthorized = true,
    signal,
    headers = {},
  } = options;

  const response = await send(path, { method, body, auth, signal, headers });

  if (response.status === 401 && auth && retryOnUnauthorized && !path.startsWith('/auth/login')) {
    const token = await refreshAccessToken();
    if (token) {
      const retried = await send(path, { method, body, auth, signal, headers });
      return parseResponse<T>(retried);
    }
    notifySessionExpired();
  }

  return parseResponse<T>(response);
}

interface SendOptions {
  method: string;
  body?: unknown;
  auth: boolean;
  signal?: AbortSignal;
  headers: Record<string, string>;
}

async function send(path: string, options: SendOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;

  try {
    return await fetch(`${BASE_URL}${path}`, {
      method: options.method,
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal ?? AbortSignal.timeout(15_000),
    });
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new AppError('NETWORK', 'The request timed out. Check your connection.', 0);
    }
    throw new AppError('NETWORK', 'Cannot reach the booking service right now.', 0);
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) return undefined as T;

  const contentType = response.headers.get('content-type') ?? '';
  const payload = contentType.includes('application/json') ? await response.json() : undefined;

  if (!response.ok) {
    const body = (payload ?? {}) as {
      code?: string;
      message?: string | string[];
      statusCode?: number;
      details?: unknown;
    };
    const message = Array.isArray(body.message)
      ? body.message.join('; ')
      : body.message ?? response.statusText ?? 'Request failed';

    throw new AppError(
      body.code ?? `HTTP_${response.status}`,
      message,
      body.statusCode ?? response.status,
      body.details,
    );
  }

  return payload as T;
}

async function performRefresh(): Promise<string | null> {
  refreshTimedOut = false;
  try {
    const response = await fetch(`${BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      credentials: 'include',
      body: '{}',
      signal: AbortSignal.timeout(6_000),
    });
    if (!response.ok) {
      setAccessToken(null);
      return null;
    }
    const data = (await response.json()) as { accessToken?: string };
    if (typeof data.accessToken !== 'string') {
      setAccessToken(null);
      return null;
    }
    setAccessToken(data.accessToken);
    return data.accessToken;
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    refreshTimedOut = name === 'TimeoutError' || name === 'AbortError';
    setAccessToken(null);
    return null;
  }
}

/** Single-flight refresh: concurrent 401s share one rotation request. */
export function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function notifySessionExpired(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  }
}

export { BASE_URL, SESSION_EXPIRED_EVENT };
