import { NextResponse } from "next/server";

const UPSTREAM = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
] as const;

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
        signal: AbortSignal.timeout(90_000),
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
