import type { OsmElement } from "./types";

const CACHE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// One in-flight Promise per cache key (guards React Strict Mode double mount).
const _promises: Record<
  string,
  Promise<{ elements: OsmElement[] }> | undefined
> = {};

export async function fetchOverpassCached(
  cacheKey: string,
  query: string,
  retries = 3,
  delayMs = 2000,
): Promise<{ elements: OsmElement[] }> {
  const existing = _promises[cacheKey];
  if (existing) return existing;

  try {
    const raw = localStorage.getItem(cacheKey);
    if (raw) {
      const { ts, data } = JSON.parse(raw);
      if (Date.now() - ts < CACHE_TTL_MS && Array.isArray(data?.elements))
        return data;
      localStorage.removeItem(cacheKey);
    }
  } catch {
    /* ignore */
  }

  _promises[cacheKey] = (async () => {
    // A saved copy of the answer ships with the site (public/osm-snapshot).
    // The map shows it at once, so a slow or dead Overpass server cannot
    // block the page; fresh data goes to the cache for the next visit.
    const snapshot = await loadSnapshot(cacheKey);
    if (snapshot) {
      void fetchFromOverpass(query, 1, 0)
        .then((data) => {
          // A sick server can answer with a short or empty list: keep the
          // snapshot then.
          if (data.elements.length >= snapshot.elements.length / 2)
            saveToCache(cacheKey, data);
        })
        .catch(() => {
          /* the snapshot is already on the map */
        });
      return snapshot;
    }
    const data = await fetchFromOverpass(query, retries, delayMs);
    saveToCache(cacheKey, data);
    return data;
  })().finally(() => {
    delete _promises[cacheKey];
  });

  return _promises[cacheKey]!;
}

type OverpassAnswer = { elements: OsmElement[] };

function saveToCache(cacheKey: string, data: OverpassAnswer) {
  try {
    localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data }));
  } catch {
    /* ignore */
  }
}

async function loadSnapshot(cacheKey: string): Promise<OverpassAnswer | null> {
  try {
    const res = await fetch(`/osm-snapshot/${cacheKey}.json`);
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.elements) && data.elements.length > 0
      ? data
      : null;
  } catch {
    return null;
  }
}

async function fetchFromOverpass(
  query: string,
  retries: number,
  delayMs: number,
): Promise<OverpassAnswer> {
  let lastErr: Error = new Error("no attempts");
  // Browser → our Next.js route → Overpass (avoids 406/CORS from direct calls).
  for (let attempt = 0; attempt < retries; attempt++) {
    if (attempt > 0)
      await new Promise((r) => setTimeout(r, delayMs * (attempt + 1)));
    try {
      const res = await fetch("/api/overpass", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      if (res.status === 429 || res.status === 504) {
        console.warn(
          `[Overpass] ${res.status} on attempt ${attempt + 1}/${retries}, retrying…`,
        );
        lastErr = new Error(`Overpass HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) throw new Error(`Overpass HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data?.elements))
        throw new Error("Overpass answer has no elements");
      return data;
    } catch (e) {
      lastErr = e as Error;
      console.warn(
        `[Overpass] attempt ${attempt + 1}/${retries} failed:`,
        lastErr.message,
      );
    }
  }
  throw lastErr;
}
