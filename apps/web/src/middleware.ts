import { NextRequest, NextResponse } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

function isPublicPath(path: string): boolean {
  if (path === "/") return true;
  if (path.startsWith("/feed")) return true;
  if (path === "/pricing") return true;
  if (path.startsWith("/legal")) return true;
  if (path.startsWith("/reports")) return true;
  if (path.startsWith("/sign-in") || path.startsWith("/sign-up")) return true;
  if (path === "/login" || path === "/signup") return true;
  if (path === "/api/health") return true;
  if (path.startsWith("/api/auth")) return true;
  if (path.startsWith("/api/webhooks/")) return true;
  if (path === "/api/referrals/capture") return true;
  if (path.startsWith("/api/v1")) return true;
  if (path.startsWith("/watchlists/shared/")) return true;
  if (path.startsWith("/invite/")) return true;
  return false;
}

export function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  if (path.startsWith("/app/watchlists/shared/")) {
    const token = path.slice("/app/watchlists/shared/".length).replace(/\/$/, "");
    if (token) {
      return NextResponse.redirect(new URL(`/watchlists/shared/${token}`, req.url));
    }
  }

  if (isPublicPath(path)) {
    return NextResponse.next();
  }

  if (!getSessionCookie(req)) {
    const url = new URL("/sign-in", req.url);
    const returnPath = `${req.nextUrl.pathname}${req.nextUrl.search}`;
    url.searchParams.set("callbackUrl", returnPath);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
