export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import { ACCOUNT_SESSION_MAX_AGE, JL_ACCOUNT_COOKIE, createAccountSession, isAccountSessionConfigured, isAccountGenerationEnabled, normalizeAccountEmail } from "../../../../lib/account-session";
import { resolveSubscriptionAccess } from "../../../../lib/subscription-access";
import { assertAuthRequestActive, AuthRequestBodyError, readAuthRequestBody } from "../../../../lib/auth-request-body";

function getSupabase() {
  return createClient(process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 40,
};

export async function POST(req) {
  try {
    const cookieStore = await cookies();
    if ((req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() !== "application/json")
      return NextResponse.json({ success: false, message: "Bitte JSON senden." }, { status: 415 });
    if (!isAccountSessionConfigured()) return NextResponse.json(
      { success: false, message: "Die Anmeldung ist derzeit nicht verfügbar. Bitte später erneut versuchen." }, { status: 503 });
    let body;
    try { body = await readAuthRequestBody(req); assertAuthRequestActive(req); } catch (error) {
      const controlled = error instanceof AuthRequestBodyError;
      return NextResponse.json({ success: false, message: controlled ? error.message : "Ungültige Anfrage." }, { status: controlled ? error.status : 400 });
    }
    const supabase = getSupabase();

    const email = normalizeAccountEmail(body?.email);

    const code =
      typeof body?.code === "string"
        ? body.code.trim()
        : "";

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{6}$/.test(code)
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "E-Mail oder Login-Code ungültig.",
        },
        { status: 400 }
      );
    }

    const { data: loginCode, error: codeError } = await supabase
      .from("login_codes")
      .select("code_hash, expires_at, attempts")
      .eq("email", email)
      .maybeSingle();
    assertAuthRequestActive(req);

    if (codeError) {
      console.error("Login-Code Fehler:", codeError);

      return NextResponse.json(
        { success: false, message: "Serverfehler." },
        { status: 500 }
      );
    }

    if (!loginCode) {
      return NextResponse.json(
        {
          success: false,
          message: "Login-Code ungültig oder abgelaufen.",
        },
        { status: 400 }
      );
    }

    const expiresAt = new Date(loginCode.expires_at).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      await supabase
        .from("login_codes")
        .delete()
        .eq("email", email).eq("code_hash", loginCode.code_hash);
      assertAuthRequestActive(req);

      return NextResponse.json(
        {
          success: false,
          message: "Login-Code ist abgelaufen.",
        },
        { status: 400 }
      );
    }

    if ((loginCode.attempts || 0) >= 5) {
      // Keep requested_at: exhausting a code must not remove the resend cooldown.
      // The request route replaces this row atomically after that cooldown.
      return NextResponse.json(
        {
          success: false,
          message: "Zu viele Versuche. Bitte neuen Code anfordern.",
        },
        { status: 429 }
      );
    }

    const attempts = loginCode.attempts || 0;
    const { data: attempt, error: attemptError } = await supabase.from("login_codes")
      .update({ attempts: attempts + 1 }).eq("email", email).eq("code_hash", loginCode.code_hash)
      .eq("attempts", attempts).select("email").maybeSingle();
    assertAuthRequestActive(req);
    if (attemptError) return NextResponse.json({ success: false, message: "Serverfehler." }, { status: 500 });
    if (!attempt) return NextResponse.json({ success: false, message: "Code wird bereits geprüft. Bitte erneut versuchen." }, { status: 429 });

    const validCode = await bcrypt.compare(
      code,
      loginCode.code_hash
    );
    assertAuthRequestActive(req);

    if (!validCode) {
      return NextResponse.json(
        {
          success: false,
          message: "Login-Code ist nicht korrekt.",
        },
        { status: 400 }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("userprofile")
      .select("email, is_premium, is_admin" + (isAccountGenerationEnabled() ? ",account_generation" : ""))
      .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
      .maybeSingle();
    assertAuthRequestActive(req);

    if (profileError || !profile || normalizeAccountEmail(profile.email) !== email) {
      return NextResponse.json(
        {
          success: false,
          message: "Benutzerkonto nicht gefunden.",
        },
        { status: 400 }
      );
    }

    if (isAccountGenerationEnabled() && (typeof profile.account_generation !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(profile.account_generation))) {
      return NextResponse.json({ success: false, message: "Die Anmeldung ist derzeit nicht verfügbar." }, { status: 503 });
    }

    if (expiresAt <= Date.now()) return NextResponse.json(
      { success: false, message: "Login-Code ist abgelaufen." }, { status: 400 });

    const subscription = profile.is_admin === true && profile.is_premium !== true ? { paid: false, paidUntil: null }
      : await resolveSubscriptionAccess(supabase, email, { legacyPaid: profile.is_premium === true });
    assertAuthRequestActive(req);
    const accountToken = createAccountSession(email, Date.now(), {
      paid: subscription.paid, paidUntil: subscription.paidUntil, accessType: subscription.accessType, admin: profile.is_admin === true,
      authenticatedAt: Math.floor(Date.now() / 1000),
      ...(isAccountGenerationEnabled() ? { accountGeneration: profile.account_generation } : {}),
    });
    assertAuthRequestActive(req);
    if (!accountToken) return NextResponse.json({ success: false, message: "Die Anmeldung ist derzeit nicht verfügbar." }, { status: 503 });
    const { data: consumed, error: consumeError } = await supabase
      .from("login_codes")
      .delete()
      .eq("email", email).eq("code_hash", loginCode.code_hash).select("email").maybeSingle();
    assertAuthRequestActive(req);
    if (consumeError) return NextResponse.json({ success: false, message: "Serverfehler." }, { status: 500 });
    if (!consumed) return NextResponse.json({ success: false, message: "Login-Code bereits verwendet. Bitte neuen Code anfordern." }, { status: 400 });

    cookieStore.set({
      name: "jl_session",
      value: "1",
      ...COOKIE_OPTS,
    });

    cookieStore.set({
      name: "jl_email",
      value: email,
      ...COOKIE_OPTS,
    });

    cookieStore.set({
      name: JL_ACCOUNT_COOKIE,
      value: accountToken || "",
      ...COOKIE_OPTS,
      maxAge: accountToken ? ACCOUNT_SESSION_MAX_AGE : 0,
    });

    if (subscription.paid) {
      cookieStore.set({
        name: "jl_paid",
        value: "1",
        ...COOKIE_OPTS,
      });
    } else {
      cookieStore.set({
        name: "jl_paid",
        value: "",
        ...COOKIE_OPTS,
        maxAge: 0,
      });
    }

    if (profile.is_admin === true) {
      cookieStore.set({
        name: "jl_admin",
        value: "1",
        ...COOKIE_OPTS,
      });
    } else {
      cookieStore.set({
        name: "jl_admin",
        value: "",
        ...COOKIE_OPTS,
        maxAge: 0,
      });
    }

    return NextResponse.json({
      success: true,
      paid: subscription.paid,
      admin: profile.is_admin === true,
      message: "Login erfolgreich.",
    });
  } catch (error) {
    if (error instanceof AuthRequestBodyError) return NextResponse.json(
      { success: false, message: error.message }, { status: error.status });
    console.error("Verify-Code Fehler:", error);

    return NextResponse.json(
      {
        success: false,
        message: error?.status === 503 ? "Dein Konto ist derzeit nicht verfügbar. Bitte erneut versuchen." : "Serverfehler.",
      },
      { status: error?.status === 503 ? 503 : 500 }
    );
  }
}
