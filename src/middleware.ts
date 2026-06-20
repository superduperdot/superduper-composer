import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Root page handles its own auth/config check and redirects accordingly
  if (pathname === "/") return NextResponse.next();

  const cookie = request.headers.get("Cookie") ?? "";
  const hasSession = /session=[a-f0-9]{64}/.test(cookie);

  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!login|setup|api|_next/static|_next/image|favicon\\.ico).*)",
  ],
};
