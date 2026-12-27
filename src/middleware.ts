import { NextResponse, type NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  const embedded =
    request.nextUrl.searchParams.get("embedded") === "1" ||
    request.nextUrl.searchParams.has("host") ||
    request.headers.get("sec-fetch-dest") === "iframe";
  const headers = new Headers(request.headers);
  if (embedded) headers.set("x-stamptag-embedded", "1");
  else headers.delete("x-stamptag-embedded");
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
