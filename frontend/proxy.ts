import { NextResponse, type NextRequest } from "next/server";

// The browser only talks to Next.js, so the login cookie stays on one domain.
// API_URL is read per request: one image works in every environment.
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  return NextResponse.rewrite(new URL(pathname + search, process.env.API_URL));
}

export const config = { matcher: "/api/:path*" };
