import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Allow access to auth & login routes; otherwise require user
  const { pathname } = request.nextUrl;
  const isPublic =
    pathname.startsWith("/login") ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/plima") ||
    // Quiz AI funnel — leads come from TT/IG/DM and must access without auth.
    // /quiz form, /quiz/result/[id] result page, /api/quiz/* submit/fetch.
    pathname.startsWith("/quiz") ||
    pathname.startsWith("/api/quiz") ||
    // Affiliate redirect endpoints (Spinova casino sponsorship, etc.) —
    // public so Linktree visitors land on the right destination without
    // hitting the HQ login gate.
    pathname === "/spin" ||
    pathname.startsWith("/r/") ||
    // Bio link aggregator — replaces terminated linktr.ee/lamon.
    // Public so anyone visiting from IG/TT bio lands directly.
    pathname === "/links" ||
    // Baywash client microsite — premium auto detailing studio, Viškovo.
    // Public so Max's clients (and Max himself!) land without HQ login gate.
    pathname.startsWith("/baywash") ||
    // Haroon AI DM Setter demo - proof-of-concept page for partnership
    // pitch. Public so Haroon can open without HQ login gate.
    pathname.startsWith("/haroon-demo") ||
    pathname.startsWith("/api/haroon-chat") ||
    // Daniel mobile call trigger - Leonardo's personal phone-from-anywhere.
    // Secret-guarded inside the route, so middleware shouldn't gate it.
    pathname.startsWith("/d") ||
    pathname.startsWith("/api/daniel-call") ||
    // Live listen-along page for Daniel cold calls (secret-guarded)
    pathname.startsWith("/listen") ||
    pathname.startsWith("/api/listen") ||
    pathname.startsWith("/api/webhooks") ||
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/api/inngest") ||
    // /api/admin/* uses x-backfill-secret header auth instead of session
    pathname.startsWith("/api/admin") ||
    // /api/owner-radar/* self-authenticates per route: run-batch +
    // resolve-ig use x-backfill-secret; batches + today call
    // auth.getUser() internally and 401 without a session. Bypassing
    // the middleware login redirect lets the secret-gated routes run.
    pathname.startsWith("/api/owner-radar") ||
    // /api/auth/yt-connect is one-time OAuth flow (no session required)
    pathname.startsWith("/api/auth/yt-connect") ||
    pathname.startsWith("/_next") ||
    pathname === "/favicon.ico" ||
    // Public lead-magnet assets — Telegram bot links here, recipients
    // must access without login. Anything served from /public that we
    // hand out via DM/email belongs in this list.
    pathname === "/zlatna-knjiga.pdf" ||
    // Legal pages — required public access for Meta App Review
    // (Privacy Policy + Terms + Data Deletion URLs must be reachable
    // by Meta crawler without auth).
    pathname === "/privacy" ||
    pathname === "/terms" ||
    pathname === "/data-deletion";

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}
