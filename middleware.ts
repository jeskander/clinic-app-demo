import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/** Public demo — no auth gate. */
export function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|.*\\.(?:ico|png|svg|webp)$).*)"],
};
