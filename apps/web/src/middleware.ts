import { NextResponse, type NextRequest } from 'next/server';

/** Convenience redirect only. API route handlers validate each session and role in the database. */
export function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname.toLowerCase();

  // A stale registration may request the script with a literal backslash
  // before the extension. Serve the same cleanup worker for that URL too.
  if (pathname === '/sw%5c.js' || pathname === '/sw\\.js' || pathname === '/sw/.js') {
    const url = req.nextUrl.clone();
    url.pathname = '/sw.js';
    return NextResponse.rewrite(url);
  }

  if (!req.cookies.get('sese_session')) return NextResponse.redirect(new URL('/', req.url));
  return NextResponse.next();
}

export const config = { matcher: ['/admin/:path*', '/operator/:path*', '/sw%5C.js', '/sw/.js'] };
