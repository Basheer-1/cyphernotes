import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/** Refresh cookies; sensitive pages/actions enforce auth independently. */
export async function proxy(request: NextRequest) {
  if (
    process.env.NODE_ENV === "production" &&
    // The protected staging preview is for design review only; production
    // still requires the explicit public-launch flag.
    process.env.VERCEL_ENV !== "preview" &&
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
  const responseHeaders = /^\/(admin|staff|profile|verify|recover|login)(\/|$)/.test(path);
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();
  if (!config) return response;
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
  await supabase.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  if (responseHeaders) response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
