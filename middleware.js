import { NextResponse } from "next/server";
import { JL_ACCOUNT_COOKIE, readAccountSessionEdge } from "./lib/account-session-edge";
import { learningImagePaths } from "./lib/learning-image-paths";
import { learningAudioPaths } from "./lib/learning-audio-paths";
import { natureAssetPaths } from "./lib/nature-asset-paths";
import { mediaExperienceAssetPaths, mediaExperienceDocumentationPaths } from "./lib/media-experience-asset-paths";
import { knowledgeExpansionAssetPaths } from "./lib/knowledge-expansion-assets";
import { brandingAssetPaths } from "./lib/brand-config";

const LEARNING_IMAGES = new Set(learningImagePaths);
const LEARNING_AUDIO = new Set(learningAudioPaths);
const EXPERIENCE_ASSETS = new Set([...natureAssetPaths, ...mediaExperienceAssetPaths, ...mediaExperienceDocumentationPaths, ...knowledgeExpansionAssetPaths, "/lernen/offline-sw.js"]);
const APP_ICONS = new Set(["/app-icon.svg", "/android_192.png", "/android_512.png", "/apple_touch_icon.png", "/og.png", ...brandingAssetPaths]);
// Operator-requested promotional downloads: exact files, never a prefix grant.
const PROMO_DOWNLOADS = new Set([
  "/stores/app-store-de.svg",
  "/stores/google-play-de.png",
  "/stores/jagdlatein-qr.svg",
  "/stores/preview-2026-12/wild.webp",
  "/stores/preview-2026-12/revier.webp",
  "/stores/preview-2026-12/karte.webp",
  "/stores/preview-2026-12/quiz.webp",
  "/stores/preview-2026-12/wildjahr.webp",
  "/stores/preview-2026-12/pflanze.webp",
  "/stores/preview-2026-12/lernen.webp",
  "/stores/preview-2026-12/themen.webp",
  "/werbung/jagdlatein-15s-2026-11-01.html",
  "/werbung/jagdlatein-15s-2026-11-01.mp4",
  "/werbung/jagdlatein-15s-2026-11-01.zip",
  "/werbung/jagdlatein-15s-2026-11-01.jpg",
  "/werbung/jagdlatein-15s-2026-11-01.txt",
  "/werbung/jagdlatein-reel-30s-2026-11-01.html",
  "/werbung/jagdlatein-reel-30s-2026-11-01.mp4",
  "/werbung/jagdlatein-reel-30s-2026-11-01.zip",
  "/werbung/jagdlatein-reel-30s-2026-11-01.jpg",
  "/werbung/jagdlatein-reel-30s-2026-11-01.txt",
  "/werbung/jagdlatein-story-2026-11-07.html",
  "/werbung/jagdlatein-story-2026-11-07.jpg",
  "/werbung/jagdlatein-story-2026-11-07.txt",
  "/werbung/jagdlatein-story-2026-11-07.zip",
  "/werbung/jagdlatein-story-2026-11-07-30s.mp4",
  "/werbung/jagdlatein-story-2026-11-07-15s.mp4",
  "/werbung/jagdlatein-wildkunde-quiz-2026-11-12.html",
  "/werbung/jagdlatein-wildkunde-quiz-2026-11-12.mp4",
  "/werbung/jagdlatein-wildkunde-quiz-2026-11-12.png",
  "/werbung/jagdlatein-wildkunde-quiz-2026-11-12.txt",
  "/werbung/jagdlatein-wildkunde-4antworten-2026-11-12.html",
  "/werbung/jagdlatein-wildkunde-4antworten-2026-11-12.mp4",
  "/werbung/jagdlatein-wildkunde-4antworten-2026-11-12.png",
  "/werbung/jagdlatein-wildkunde-4antworten-2026-11-12.txt",
  "/werbung/jagdlatein-dein-moment-2026-11-15.html",
  "/werbung/jagdlatein-dein-moment-2026-11-15.mp4",
  "/werbung/jagdlatein-dein-moment-2026-11-15.png",
  "/werbung/jagdlatein-dein-moment-2026-11-15.txt",
  "/werbung/jagdlatein-dein-moment-2026-11-15.zip",
]);

// These exact Pages Router routes run getPaidPageProps before rendering any
// protected content. Let that live server check own the request instead of
// resolving the same account and subscriptions once in middleware and again in
// getServerSideProps. Static lessons, files and unknown admin routes still need
// the middleware check below; never broaden this to a path-prefix exception.
const SERVER_GUARDED_PAGES = new Set([
  "/ebook", "/protected/ebook", "/glossar",
  "/lernen/lernkarten", "/lernen/lernkarten-drucken", "/lernen/jagdlatein-chat",
  "/admin", "/admin/glossar", "/admin/glossar-import", "/admin/import",
  "/admin/push", "/admin/quiz", "/admin/testabos",
  "/online-kurse",
]);

function hasServerPageGuard(pathname) {
  return SERVER_GUARDED_PAGES.has(pathname) || /^\/glossar\/[^/]+$/.test(pathname);
}

const PUBLIC_PATHS = [
  "/",
  "/app",
  "/revierduell",
  "/news",
  "/community",
  "/login",
  "/review-login",
  "/registrieren",
  "/preise",
  "/impressum",
  "/datenschutz",
  "/datenschutzerklaerung.html",
  "/firebase-messaging-sw.js",
  "/manifest.webmanifest",
  "/hilfe",
  // New local-only observation tool; existing premium knowledge routes retain
  // their own access checks. No photo upload or account data is exposed here.
  "/fotohelfer",
  "/licenses/suncalc.txt",
  "/robots.txt",
  "/sitemap.xml",
  "/debug-cookies",
  "/paytest",
  "/jagdbuch/erstellen",
  // Empty viewer shell; download API separately verifies active account access.
  "/lernen/offline-rucksack",
];

// Ziel: direkt zum "Jetzt freischalten" Abschnitt springen
// Optional per Env: NEXT_PUBLIC_PAYMENT_URL="/preise#paypal-subscribe-preise"
const PAYMENT_URL =
  process.env.NEXT_PUBLIC_PAYMENT_URL || "/preise#paypal-subscribe-preise";

function redirectToPayment(req, nextPathWithQuery) {
  // PAYMENT_URL kann relativ (mit #hash) oder absolut sein
  const target =
    PAYMENT_URL.startsWith("http://") || PAYMENT_URL.startsWith("https://")
      ? new URL(PAYMENT_URL)
      : new URL(PAYMENT_URL, req.url);

  // Rücksprungziel merken
  target.searchParams.set("next", nextPathWithQuery);

  return NextResponse.redirect(target);
}

export async function middleware(req) {
  const pathname = req.nextUrl.pathname;

  // PayPal immer erlauben
  if (pathname.startsWith("/api/paypal")) return NextResponse.next();

  // API NIE blockieren
  if (pathname.startsWith("/api/")) return NextResponse.next();

  // The participant reader has no account, query or storage dependency.
  if (pathname === "/standkarte.html" || pathname === "/standkarte.js") {
    const reader = NextResponse.next();
    reader.headers.set("Cache-Control", "private, no-store, max-age=0");
    reader.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
    reader.headers.set("Referrer-Policy", "no-referrer");
    return reader;
  }

  // Static Files erlauben
  if (
    pathname.startsWith("/_next") ||
    LEARNING_IMAGES.has(pathname) || LEARNING_AUDIO.has(pathname) || EXPERIENCE_ASSETS.has(pathname) || APP_ICONS.has(pathname) || PROMO_DOWNLOADS.has(pathname) ||
    pathname.startsWith("/favicon") ||
    pathname.startsWith("/public")
  ) {
    return NextResponse.next();
  }

  // This exact route owns a fresh admin SSR check for every request, including anonymous requests.
  if (pathname === '/admin/revier-kaernten-vorschau') return NextResponse.next();

  // Session prüfen
  const token = req.cookies.get(JL_ACCOUNT_COOKIE)?.value;
  const session = await readAccountSessionEdge(token);
  const hasSession = Boolean(session);
  let access = session;
  let renewedCookie = null;

  const isPublic = PUBLIC_PATHS.includes(pathname);
  const isAccountPage = ["/konto", "/mein-revier", "/pruefungsziel", "/meine-kurse", "/auswertungen", "/dashboard", "/quiz-app/stats", "/quiz/stats"].includes(pathname)
    || /^\/community\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(pathname);

  // gewünschte Zielseite merken (inkl. Query)
  const nextPathWithQuery = `${req.nextUrl.pathname}${req.nextUrl.search}`;

  // Signed identity is only a hand-off, never an entitlement grant. Even stale
  // unpaid/admin claims must reach the authoritative server guard so it can
  // check current generation, role and coverage. Unsigned requests retain their
  // existing payment/login redirects.
  if (session && hasServerPageGuard(pathname)) return NextResponse.next();

  // Existing signed identity sessions are upgraded without losing account data.
  // Refresh permissions regularly so removed subscriptions do not last 40 days.
  // Account pages and the community require a signed identity, not subscription
  // coverage. Their APIs check the current account separately; a provider outage
  // must not prevent an unpaid member from reaching their own account or thread.
  if (session && !isPublic && !isAccountPage && (process.env.ACCOUNT_DELETION_ENABLED === "true" ||
    process.env.ACCOUNT_GENERATION_ENABLED === "true" ||
    process.env.APPLE_SUBSCRIPTIONS_ENABLED === "true" ||
    !(session.accessExpiresAt > Math.floor(Date.now() / 1000)))) {
    try {
      const check = await fetch(new URL("/api/auth/status", req.url), {
        headers: { Cookie: `${JL_ACCOUNT_COOKIE}=${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      const status = await check.json();
      if (!check.ok) return new NextResponse("Der Kontozugriff ist vorübergehend nicht verfügbar. Bitte erneut versuchen.",
        { status: 503, headers: { "Cache-Control": "private, no-store" } });
      access = status.loggedIn ? { paid: status.paid === true, admin: status.admin === true } : null;
      renewedCookie = check.headers.get("set-cookie");
    } catch {
      return new NextResponse("Der Kontozugriff ist vorübergehend nicht verfügbar. Bitte erneut versuchen.",
        { status: 503, headers: { "Cache-Control": "private, no-store" } });
    }
  }

  function finish(response) {
    if (renewedCookie) response.headers.append("set-cookie", renewedCookie);
    return response;
  }

  // Das eigene Konto bleibt auch ohne aktives Premium erreichbar.
  if (isAccountPage) {
    if (hasSession && access) return finish(NextResponse.next());
    const login = new URL("/login", req.url);
    login.searchParams.set("next", nextPathWithQuery);
    return finish(NextResponse.redirect(login));
  }

  // 1) NICHT eingeloggt + protected → direkt "Jetzt freischalten" auf /preise
  if ((!hasSession || !access) && !isPublic) {
    return finish(redirectToPayment(req, nextPathWithQuery));
  }

  // 2) Eingeloggt aber NICHT bezahlt (und kein Admin) + protected → ebenfalls /preise#...
  if (hasSession && !access?.paid && !access?.admin && !isPublic) {
    return finish(redirectToPayment(req, nextPathWithQuery));
  }

  // Admin pages also require a signed admin entitlement, beyond premium.
  if (pathname.startsWith("/admin") && !access?.admin) {
    return finish(NextResponse.redirect(new URL("/konto", req.url)));
  }
  return finish(NextResponse.next());
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|api/).*)"],
};
