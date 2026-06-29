import { NextResponse } from "next/server";
import { isDemoServer } from "./config";

const WINDOW_MS = 60 * 60 * 1000;
const MAX_REQUESTS = 40;

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function clientIp(req: Request): string {
  const xf = req.headers.get("x-forwarded-for");
  if (xf) return xf.split(",")[0]?.trim() || "unknown";
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function checkRateLimit(ip: string): NextResponse | null {
  const now = Date.now();
  let bucket = buckets.get(ip);
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(ip, bucket);
  }
  bucket.count += 1;
  if (bucket.count > MAX_REQUESTS) {
    return NextResponse.json(
      { error: "Demo rate limit reached. Try again in an hour." },
      { status: 429 },
    );
  }
  return null;
}

/** Demo API routes: require DEMO_MODE and apply per-IP rate limiting. */
export function requireDemoApi(req: Request): NextResponse | null {
  if (!isDemoServer()) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  return checkRateLimit(clientIp(req));
}
