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
 *
 * A rent or return can update the remembered data directly with the changed
 * objects and the ETag of the new state (updateCachedResponse). A response that
 * was requested before such a local update is ignored, so it cannot put an
 * older ETag and data back over the updated copy.
 */
const lastResponse = new Map<string, { etag: string; data: unknown }>();
// Local updates per URL, so an update of one URL cannot make a fetch of
// another URL discard its response.
const localUpdates = new Map<string, number>();

export async function conditionalFetcher(url: string): Promise<any> {
  const previous = lastResponse.get(url);
  const updatesAtStart = localUpdates.get(url) ?? 0;
  const res = await fetch(url, {
    headers: previous ? { "If-None-Match": previous.etag } : undefined,
  });

  const current = lastResponse.get(url);
  if (updatesAtStart !== (localUpdates.get(url) ?? 0) && current) {
    return current.data;
  }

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

/**
 * Replaces the remembered data for `url` with `update(current)` and stores the
 * ETag that belongs to it. Returns the new data, so the caller can hand the
 * same object to SWR.
 */
export function updateCachedResponse(
  url: string,
  etag: string,
  update: (current: any) => any,
): any {
  const data = update(lastResponse.get(url)?.data);
  lastResponse.set(url, { etag, data });
  localUpdates.set(url, (localUpdates.get(url) ?? 0) + 1);
  return data;
}

/**
 * Drops the remembered ETag and data for `url`, so the next request is an
 * unconditional full fetch. Used when a local action failed: the copy may be
 * wrong while its ETag still matches the server, and a 304 would keep it wrong.
 */
export function forgetCachedResponse(url: string): void {
  lastResponse.delete(url);
}
