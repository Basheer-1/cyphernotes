import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/config";

/** Refresh cookies only; every protected page/action must authorize independently. */
export async function proxy(request: NextRequest) {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.CYPHERNOTES_PUBLIC_LAUNCH !== "true"
  ) {
    return new NextResponse("CypherNotes is awaiting launch approval.", {
      status: 503,
      headers: {
        "Cache-Control": "private, no-store",
        "Retry-After": "3600",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }
  const path = request.nextUrl.pathname;
  if (!/^\/(verify|recover|login|staff|admin|profile|forum|browse|notes|contributors|api\/staff|api\/notes|api\/avatars)(\/|$)/.test(path) && path !== "/") return NextResponse.next();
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
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        Object.entries(headers).forEach(([name, value]) =>
          response.headers.set(name, value),
        );
      },
    },
  });
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (education) {
    let allowed = false;
    if (!error && user) {
      const { data: staff } = await supabase
        .from("staff_members")
        .select("role")
        .eq("user_id", user.id)
        .maybeSingle();
      allowed = staff?.role === "admin" || staff?.role === "contributor";
      if (!allowed) {
        const { data: name, error: profileError } = await supabase.rpc(
          "student_reader_profile",
        );
        allowed = !profileError && typeof name === "string" && Boolean(name);
      }
    }
    if (!allowed) {
      const denied = path.startsWith("/api/")
        ? NextResponse.json({ error: "Verification required" }, { status: 401 })
        : NextResponse.redirect(new URL("/verify", request.url));
      // Preserve rotated cookies even on denial so revoked/expired sessions settle.
      for (const cookie of response.cookies.getAll())
        denied.cookies.set(cookie);
      denied.headers.set("Cache-Control", "private, no-store");
      denied.headers.set("X-Robots-Tag", "noindex, nofollow");
      return denied;
    }
  }
  // Authenticated responses must never enter a shared cache.
  response.headers.set("Cache-Control", "private, no-store");
  response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};  // Refresh sessions, but never require sign-in to read public pages.
  await supabase.auth.getUser();
  response.headers.set("Cache-Control", "private, no-store");
  if (/^\/(admin|staff|profile|verify|recover|login)(\/|$)/.test(path))
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
