import { NextResponse, type NextRequest } from "next/server";
import { getSessionCookie } from "better-auth/cookies";

const AUTH_PAGES = new Set(["/dang-nhap", "/dang-ky"]);

/**
 * Chỉ kiểm tra sự tồn tại của cookie để chuyển hướng sớm.
 * Đây KHÔNG phải lớp bảo mật: mọi trang/API đều xác thực session thật trong DB.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasSessionCookie = Boolean(getSessionCookie(request));
  const isAuthPage = AUTH_PAGES.has(pathname);

  if (!hasSessionCookie && !isAuthPage) {
    const loginUrl = new URL("/dang-nhap", request.url);
    const target = `${pathname}${search}`;
    if (target !== "/") {
      loginUrl.searchParams.set("next", target);
    }
    return NextResponse.redirect(loginUrl);
  }

  if (hasSessionCookie && isAuthPage) {
    return NextResponse.redirect(new URL("/du-an", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/du-an/:path*", "/quan-tri/:path*", "/dang-nhap", "/dang-ky"],
};
