import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { MCP_TOKEN_HEADER, MCP_TOKEN_QUERY } from "@/lib/mcp/constants";

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const isLoggedIn = !!req.auth;
  const isLogin = pathname.startsWith("/login");
  const isAuthApi = pathname.startsWith("/api/auth");
  const isCron = pathname.startsWith("/api/cron");
  const isMcp = pathname === "/api/mcp" || pathname.startsWith("/api/mcp/");

  if (isMcp) {
    const token = req.nextUrl.searchParams.get(MCP_TOKEN_QUERY);
    const url = req.nextUrl.clone();
    url.search = "";
    const headers = new Headers(req.headers);
    if (token) headers.set(MCP_TOKEN_HEADER, token);
    return NextResponse.rewrite(url, { request: { headers } });
  }

  if (isAuthApi || isCron) return NextResponse.next();

  if (!isLoggedIn && !isLogin) {
    const url = new URL("/login", req.nextUrl.origin);
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  if (isLoggedIn && isLogin) {
    return NextResponse.redirect(new URL("/dashboard", req.nextUrl.origin));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
