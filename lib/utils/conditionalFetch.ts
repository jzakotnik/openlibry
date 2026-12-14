/**
 * SWR fetcher for polled JSON endpoints that answer conditional requests
 * (ETag / If-None-Match, see pages/api/rental.ts).
 *
 * It remembers the last ETag and the parsed data per URL. If the server
 * answers "304 Not Modified" the *same data object* is returned again, so
 * there is nothing to download, parse or compare, and SWR does not re-render.
 * Because the request carries its own If-None-Match header, the browser hands
 * the 304 to this code instead of silently replaying its HTTP cache.
 *
 * Non-2xx responses behave like the plain `fetch(url).then(r => r.json())`
 * fetcher this replaces (the body is returned as data) and reset the memory,
 * so the next poll always fetches a full response.
 */
const lastResponse = new Map<string, { etag: string; data: unknown }>();

export async function conditionalFetcher(url: string): Promise<any> {
  const previous = lastResponse.get(url);
  const res = await fetch(url, {
    headers: previous ? { "If-None-Match": previous.etag } : undefined,
  });

  if (res.status === 304 && previous) {
    return previous.data;
  }

  const data = await res.json();
  const etag = res.ok ? res.headers.get("ETag") : null;
  if (etag) {
    lastResponse.set(url, { etag, data });
  } else {
    lastResponse.delete(url);
  }
  return data;
}
