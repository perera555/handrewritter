import { NextResponse, type NextRequest } from "next/server";

// Optimistic check only: every API route verifies the session itself.
export function proxy(request: NextRequest) {
  if (!request.cookies.has("sdr_session")) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/workspace/:path*"],
};
