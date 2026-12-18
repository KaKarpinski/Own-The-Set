import { NextResponse, type NextRequest } from "next/server";
import { loginPathWithNext } from "@/lib/auth/paths";
import { updateSession } from "@/lib/supabase/proxy";

// Signed-in areas. Role checks happen in the pages (src/lib/auth/session.ts); the proxy only does
// the optimistic "signed out → /login" redirect and keeps the session cookies fresh.
const PROTECTED_PREFIXES = ["/app", "/trainer", "/admin", "/onboarding"];

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export async function proxy(request: NextRequest) {
  const { response, userId } = await updateSession(request);

  if (!userId && isProtected(request.nextUrl.pathname)) {
    const target = loginPathWithNext(`${request.nextUrl.pathname}${request.nextUrl.search}`);
    const redirect = NextResponse.redirect(new URL(target, request.url));
    // Keep any cookie changes (e.g. a cleared expired session).
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return response;
}

export const config = {
  matcher: [
    // Everything except Next internals and static files.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml|webmanifest)$).*)",
  ],
};
