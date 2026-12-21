import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session";

const publicPaths = [
  "/signin",
  "/setup",
  "/forgot-password",
  "/reset-password",
];

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if(pathname==="/api/health" && ["GET","HEAD"].includes(request.method))return NextResponse.next();
  if(pathname.startsWith("/api/")&&!["GET","HEAD","OPTIONS"].includes(request.method)){
    const origin=request.headers.get("origin");
    const host=request.headers.get("host");
    const configured=process.env.NEXT_PUBLIC_SITE_URL;
    if(request.headers.get("sec-fetch-site")==="cross-site" ||
      (origin && (configured ? origin!==new URL(configured).origin : origin!=="https://"+host && origin!=="http://"+host))){
      return NextResponse.json({error:"Use the application to submit this request."},{status:403});
    }
    if(Number(request.headers.get("content-length"))>2097152)
      return NextResponse.json({error:"Request exceeds 2 MB."},{status:413});
  }
  const isPublicPath = publicPaths.includes(pathname);
  const isAuthApi =
    pathname === "/api/auth/login" ||
    pathname === "/api/auth/logout" ||
    pathname === "/api/auth/me" ||
    pathname === "/api/auth/setup" ||
    pathname === "/api/auth/password-reset";
  const isPublicCatalogPath =
    pathname === "/destinations" || pathname.startsWith("/destinations/");
  if (/^\/itinerary\/[^/]+\/?$/.test(pathname)) {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  }
  const isPublicProposalApi =
    /^\/api\/proposals\/[^/]+(?:\/pdf)?$/.test(pathname) &&
    (request.method === "GET" || request.method === "PATCH");
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const claims = token ? await verifySessionToken(token) : undefined;

  if (isPublicPath) {
    if (claims) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }
  if (
    isAuthApi ||
    isPublicProposalApi ||
    isPublicCatalogPath ||
    pathname === "/api/inquiries"
  ) {
    return NextResponse.next();
  }

  if (!claims) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Please sign in to continue." },
        { status: 401 },
      );
    }
    const signIn = new URL("/signin", request.url);
    signIn.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(signIn);
  }

  if (
    (pathname.startsWith("/admin/") || pathname.startsWith("/api/admin/team")) &&
    claims.role !== "admin"
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Admin access is required." },
        { status: 403 },
      );
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|rusetat-logo.png|great-zimbabwe.png).*)",
  ],
};
