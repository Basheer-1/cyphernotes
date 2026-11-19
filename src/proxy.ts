import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/** Refresh cookies; sensitive pages/actions enforce auth independently. */
export async function proxy(request: NextRequest) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.CYPHERNOTES_PUBLIC_LAUNCH !== "true"
  ) {
    return new NextResponse("SMIU Notes is awaiting launch approval.", {
      status: 503,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": "3600",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }
  const path = request.nextUrl.pathname;
  const responseHeaders = /^\/(admin|staff|profile|verify|recover|login|notifications|api)(\/|$)/.test(path) || path === "/forum/new";
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  if (!config) {
    if (responseHeaders) {
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
    }
    return response;
  }
  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([name, value]) => response.headers.set(name, value));
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();
  // A non-dismissible UI alone is not a security boundary. Enforce the
  // enrollment check for every authenticated page, action and API request.
  if (user && !/^\/(password-setup|verify|recover|login)(\/|$)/.test(path)) {
    const { data: needsPassword, error: statusError } =
      await supabase.rpc("student_password_setup_required");
    if (statusError) {
      return new NextResponse("Unable to check account security. Please retry.", {
        status: 503,
        headers: { "Cache-Control": "private, no-store" },
      });
    }
    if (needsPassword === true) {
      const blocked = request.method !== "GET" && request.method !== "HEAD";
      if (blocked || path.startsWith("/api/")) {
        return new NextResponse("Complete password setup before continuing.", {
          status: 403,
          headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex" },
        });
      }
      const redirectResponse = NextResponse.redirect(new URL("/password-setup", request.url));
      response.cookies.getAll().forEach(({ name, value, ...options }) =>
        redirectResponse.cookies.set(name, value, options));
      redirectResponse.headers.set("Cache-Control", "private, no-store");
      return redirectResponse;
    }
  }
  response.headers.set("Cache-Control", "private, no-store");
  if (responseHeaders) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};

