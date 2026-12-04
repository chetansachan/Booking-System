import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiRequest, setAccessToken } from './client';
import { AppError } from './errors';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('apiRequest', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    setAccessToken('stale-token');
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    setAccessToken(null);
    vi.unstubAllGlobals();
  });

  it('adds the bearer token and parses JSON', async () => {
    fetchMock.mockResolvedValueOnce(json({ id: 'booking-1' }));

    await expect(apiRequest('/bookings/me')).resolves.toEqual({ id: 'booking-1' });

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer stale-token');
    expect(init.credentials).toBe('include');
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({ code: 'UNAUTHORIZED', message: 'expired', statusCode: 401 }, 401),
      )
      .mockResolvedValueOnce(json({ accessToken: 'fresh-token' }))
      .mockResolvedValueOnce(json({ id: 'booking-1' }));

    await expect(apiRequest('/bookings/me')).resolves.toEqual({ id: 'booking-1' });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const refreshInit = fetchMock.mock.calls[1]?.[1] as RequestInit;
    expect(fetchMock.mock.calls[1]?.[0]).toContain('/auth/refresh');
    expect(refreshInit.credentials).toBe('include');
    const retryInit = fetchMock.mock.calls[2]?.[1] as RequestInit;
    expect((retryInit.headers as Record<string, string>).Authorization).toBe('Bearer fresh-token');
  });

  it('maps a backend error code into AppError', async () => {
    fetchMock.mockResolvedValueOnce(
      json(
        {
          code: 'SLOT_UNAVAILABLE',
          message: 'The selected time range is not fully available',
          statusCode: 409,
        },
        409,
      ),
    );

    const request = apiRequest('/bookings');

    await expect(request).rejects.toMatchObject({
      code: 'SLOT_UNAVAILABLE',
      status: 409,
    });
    await expect(request).rejects.toBeInstanceOf(AppError);
  });

  it('omits the bearer token and skips refresh when auth is false', async () => {
    fetchMock.mockResolvedValueOnce(json([{ id: 'res-1' }]));

    await expect(apiRequest('/resources', { auth: false })).resolves.toEqual([{ id: 'res-1' }]);

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
