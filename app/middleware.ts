import { NextRequest, NextResponse } from "next/server";

// site.leadreev.com/<slug> serves the same published page as app.leadreev.com/w/<slug> (see
// lib/siteUrl.ts) — one Next.js app on one Worker, routed by host instead of duplicating the
// public page under a second domain.
export function middleware(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  if (host !== "site.leadreev.com") return NextResponse.next();

  const { pathname, search } = req.nextUrl;
  // robots.txt is its own metadata route (see app/robots.ts, host-aware for this exact domain) —
  // it must not be swallowed into /w/robots.txt like a page slug.
  if (pathname.startsWith("/w/") || pathname === "/robots.txt") return NextResponse.next();
  return NextResponse.rewrite(new URL(`/w${pathname}${search}`, req.url));
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
