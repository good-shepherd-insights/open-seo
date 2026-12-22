/**
 * fetch for a call that carries a stored Google access token. Google can
 * revoke that token while it still looks fresh, so a 401 refreshes it and
 * retries the call once. A dead grant fails the refresh, which marks it for
 * reconnect (getGoogleAccessToken); the caller then sees the first 401.
 * The retry gets its own `timeoutMs`, so the refresh doesn't eat its time.
 */
export function refreshingFetch(
  refresh: () => Promise<string>,
  timeoutMs: number,
): typeof fetch {
  return async (input, init) => {
    const response = await fetch(input, init);
    if (response.status !== 401) return response;
    const token = await refresh().catch(() => null);
    if (!token) return response;
    const headers = new Headers(init?.headers);
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(input, {
      ...init,
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
  };
}
