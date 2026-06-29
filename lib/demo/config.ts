/** Server: enables /api/demo routes. Set DEMO_MODE=true on public demo deploys. */
export function isDemoServer(): boolean {
  if (process.env.DEMO_MODE === "true") return true;
  // Local `npm run dev` — demo works without extra env on the private repo too.
  if (process.env.NODE_ENV === "development") return true;
  return false;
}

/** Client: demo UI (set on public demo deploy). */
export function isDemoClient(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "true";
}
