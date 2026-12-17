import { NextResponse } from "next/server";

// Public Overpass servers, tried in order. Any of them can be down for hours,
// so the list has several independent ones.
const UPSTREAM = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.openstreetmap.fr/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
] as const;

/** Time for one server. All servers must fit into `maxDuration`. */
const UPSTREAM_TIMEOUT_MS = 18_000;

const USER_AGENT =
  "humanitarian-routing-web/1.0 (Lviv humanitarian routing; Next.js server proxy)";

/** Vercel Pro allows up to 300s; Hobby caps at 10s regardless. */
export const maxDuration = 60;
export const runtime = "nodejs";

async function readQuery(request: Request): Promise<string | null> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await request.json()) as { query?: string; data?: string };
    const query = body.query ?? body.data;
    return typeof query === "string" ? query : null;
  }
  const form = await request.formData();
  const data = form.get("data");
  return typeof data === "string" ? data : null;
}

export async function POST(request: Request) {
  const query = await readQuery(request);
  if (!query?.startsWith("[out:json]")) {
    return NextResponse.json({ error: "Invalid Overpass query" }, { status: 400 });
  }
  if (query.length > 50_000) {
    return NextResponse.json({ error: "Query too large" }, { status: 400 });
  }

  const body = new URLSearchParams({ data: query }).toString();
  let lastStatus = 502;
  let lastDetail = "upstream unavailable";

  for (const url of UPSTREAM) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
          "User-Agent": USER_AGENT,
        },
        body,
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (res.status === 429 || res.status === 504 || res.status === 503) {
        lastStatus = res.status;
        lastDetail = `Overpass HTTP ${res.status} at ${url}`;
        continue;
      }

      const text = await res.text();
      if (!res.ok) {
        lastStatus = res.status;
        lastDetail = text.slice(0, 300) || `Overpass HTTP ${res.status}`;
        continue;
      }

      // A broken server answers 200 with an HTML error page: try the next one.
      if (!text.trimStart().startsWith("{")) {
        lastStatus = 502;
        lastDetail = `Overpass sent no JSON at ${url}`;
        continue;
      }

      return new NextResponse(text, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
    } catch (err) {
      lastStatus = 502;
      lastDetail = err instanceof Error ? err.message : "upstream error";
    }
  }

  return NextResponse.json(
    { error: "Overpass upstream failed", detail: lastDetail },
    { status: lastStatus >= 400 && lastStatus < 600 ? lastStatus : 502 },
  );
}
