import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import type { Database } from '@/lib/database.types';

function applyNoCacheHeaders(response: NextResponse): NextResponse {
  response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  response.headers.set('Pragma', 'no-cache');
  response.headers.set('Expires', '0');
  response.headers.set('Vary', 'Cookie');
  return response;
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // IMPORTANT: Do not put logic between createServerClient and getClaims().
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const pathname = request.nextUrl.pathname;
  const isProtected =
    pathname === '/app' ||
    pathname.startsWith('/app/') ||
    pathname === '/onboarding' ||
    pathname.startsWith('/onboarding/');

  if (isProtected) {
    if (!claims?.sub) {
      const loginUrl = request.nextUrl.clone();
      const returnPath = `${pathname}${request.nextUrl.search}`;
      loginUrl.pathname = '/login';
      loginUrl.search = `?next=${encodeURIComponent(returnPath)}`;
      const redirectResp = NextResponse.redirect(loginUrl);
      // Forward any refreshed auth cookies onto the redirect response.
      supabaseResponse.cookies.getAll().forEach((cookie) => {
        redirectResp.cookies.set(cookie.name, cookie.value, cookie);
      });
      return applyNoCacheHeaders(redirectResp);
    }
    return applyNoCacheHeaders(supabaseResponse);
  }

  // Also keep auth routes uncached so back button never exposes stale state.
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/check-email') ||
    pathname.startsWith('/auth/')
  ) {
    return applyNoCacheHeaders(supabaseResponse);
  }

  return supabaseResponse;
}
