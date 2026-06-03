import { NextRequest, NextResponse } from 'next/server';
import {
  ADMIN_SESSION_COOKIE,
  getAdminSessionSecret,
  verifyAdminSessionToken,
} from './src/lib/adminAuth';

function getSafeRedirectTarget(value: string | null): string {
  if (!value || !value.startsWith('/')) {
    return '/admin-panel';
  }

  return value;
}

function buildLoginRedirect(request: NextRequest): NextResponse {
  const loginUrl = request.nextUrl.clone();
  loginUrl.pathname = '/admin-login';
  loginUrl.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(loginUrl);
}

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value ?? '';
  const secret = getAdminSessionSecret();
  const isAuthenticated = secret
    ? await verifyAdminSessionToken(token, secret)
    : false;

  if (pathname.startsWith('/admin-panel')) {
    if (!isAuthenticated) {
      return buildLoginRedirect(request);
    }
    return NextResponse.next();
  }

  if (pathname.startsWith('/admin-login') && isAuthenticated) {
    const target = getSafeRedirectTarget(request.nextUrl.searchParams.get('next'));
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/admin-panel/:path*', '/admin-login'],
};
