// pages/index.js

import Head from "next/head";
import Seo from "../components/Seo";
import { siteBranding, siteOrganization } from "../lib/brand-config";
import { readRequestAccountSession } from "../lib/account-access";
import Link from "next/link";
import AppIcon from "../components/AppIcon";
import AppStoreLinks from "../components/AppStoreLinks";
import AppHomeStart from "../components/AppHomeStart";
import home from "../styles/Home.module.css";
import HomeNews from "../components/HomeNews";
import HomeKnowledgeNavigation from "../components/HomeKnowledgeNavigation";
import RevierMomentEntry from "../components/RevierMomentEntry";
import { getRevierMoment, getRevierMomentPreview } from "../lib/revier-moment-server";
import CommunityInvite from "../components/CommunityInvite";
import { getInitialJagdNews } from "../lib/jagd-news-server";
import { clearOfflineLearning } from "../lib/offline-learning";
import { clearReviewHistory } from "../lib/daily-review";
import { clearExamGoalProgress } from "../lib/exam-goal-progress";
import { cleanupWebPushForAccountChange } from "../lib/firebase-web-push";
import { cleanupNativePushForAccountChange } from "../lib/native-push-preferences";
import { stopUsageAnalytics } from "../lib/usage-analytics";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { detectWebCoursePlatform, readWebCoursePlatform } from "../lib/web-course-platform";
import { Capacitor } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";

// Use the request for the first paint, including older WebViews. Never send
// the user agent to the client or use this presentation hint for permissions.
const androidAppMarker = /\bJagdlateinMapLocationV1\b/;
function nativeHomeRequest(userAgent = "") {
  return androidAppMarker.test(userAgent) ||
    /\bMacintosh\b.*AppleWebKit\/.*\bMobile\/\S+$/i.test(userAgent) ||
    detectWebCoursePlatform({ userAgent }) === "native";
}

// Native bridges are available from document start and stay fixed for this
// document. On client-side navigation check them before mounting the badges.
const subscribePlatform = () => () => {};
function nativeHomeClient() {
  return window.jagdlateinPhotoCapture === true || window.jagdlateinMapLocationV1 === true ||
    androidAppMarker.test(navigator.userAgent) ||
    readWebCoursePlatform({ browserWindow: window, browserNavigator: navigator, capacitor: Capacitor }) === "native";
}

function HomeDownloads() {
  return (
    <div className={home.btnRow}>
      <AppStoreLinks />
      <div className={home.appDetails}>
        <Link href="/app#vorschau" prefetch={false} className={home.preview}>App-Vorschau</Link>
        <Link href="/app" prefetch={false} className={home.appInfo}>
          App-Infos &amp; Preise
          <AppIcon name="arrow-right" size={18} />
        </Link>
      </div>
    </div>
  );
}

export async function getServerSideProps({ req }) {
  return {
    props: {
      loggedIn: Boolean(readRequestAccountSession(req)),
      nativeRequest: nativeHomeRequest(req.headers?.["user-agent"]),
      initialNews: getInitialJagdNews(),
      revierMoment: getRevierMomentPreview(getRevierMoment()),
    },
  };
}

export default function Home({ loggedIn = false, initialNews, revierMoment, nativeRequest = false }) {
  const native = useSyncExternalStore(subscribePlatform, nativeHomeClient, () => nativeRequest);
  const mounted = useRef(false), loggingOut = useRef(false), homeIdentity = useRef({loggedIn});
  if(homeIdentity.current.loggedIn !== loggedIn) homeIdentity.current = {loggedIn};
  const currentHomeIdentity = homeIdentity.current;
  const canLogOut = () => mounted.current && loggedIn && homeIdentity.current === currentHomeIdentity;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform?.() !== "android") return;

    let registrationListener;
    let registrationErrorListener;

    async function setupPush() {
      try {
        let permission =
          await PushNotifications.checkPermissions();

        if (
          permission.receive === "prompt" ||
          permission.receive === "prompt-with-rationale"
        ) {
          permission =
            await PushNotifications.requestPermissions();
        }

        if (permission.receive !== "granted") {
          console.log(
            "Push-Benachrichtigungen nicht erlaubt"
          );
          return;
        }

        registrationListener =
          await PushNotifications.addListener(
            "registration",
            async (token) => {
              try {
                const response = await fetch("/api/push/register", {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                  },
                  body: JSON.stringify({
                    token: token.value,
                  }),
                });

                await response.json();
              } catch {
                console.error("Push-Token konnte nicht gespeichert werden.");
              }
            }
          );

        registrationErrorListener =
          await PushNotifications.addListener(
            "registrationError",
            () => {
              console.error("Push Registrierung fehlgeschlagen.");
            }
          );

        await PushNotifications.register();
      } catch {
        console.error("Push konnte nicht eingerichtet werden.");
      }
    }

    setupPush();

    return () => {
      registrationListener?.remove();
      registrationErrorListener?.remove();
    };
  }, []);

  async function logout() {
    if(!canLogOut() || loggingOut.current) return;
    loggingOut.current = true;
    stopUsageAnalytics();
    window.dispatchEvent(new Event("jagdlatein-logout"));
    try {
    const pushCleanup = await Promise.all([cleanupWebPushForAccountChange({isCurrent:canLogOut}), cleanupNativePushForAccountChange({isCurrent:canLogOut})]);
    if(!canLogOut()) return;
    const response = await fetch("/api/auth/session", {
      method: "DELETE",
    });
    if(!canLogOut()) return;
    if (!response.ok) throw new Error("Die Abmeldung konnte nicht bestätigt werden.");
    if (!clearExamGoalProgress()) window.alert("Abgemeldet. Entferne deine lokale Lernziel-Selbstkontrolle bitte über die Browserdaten dieser App.");
    if (pushCleanup.some(success => !success)) window.alert("Abgemeldet. Die Benachrichtigungen konnten auf diesem Gerät noch nicht vollständig deaktiviert werden. Schalte sie bei Bedarf in den Systemeinstellungen aus.");
    if (!clearReviewHistory()) window.alert("Abgemeldet. Entferne den lokalen Wiederholungsverlauf bitte über die Browserdaten dieser App.");
    try { await clearOfflineLearning(); } catch { window.alert("Abgemeldet. Die lokalen Downloads konnten nicht vollständig entfernt werden. Bitte im Lernrucksack entfernen oder die Browserdaten dieser App löschen."); }
    if(!canLogOut()) return;
    window.location.href = "/";
    } catch {
      if (canLogOut()) window.alert("Die Abmeldung konnte nicht bestätigt werden. Bitte erneut versuchen. Dein lokaler Lernverlauf und deine Downloads bleiben erhalten.");
    } finally { loggingOut.current = false; }
  }

  return (
    <>
      <Seo title="Jagdlatein – Lernplattform für Jäger"
        description="Jagdwissen und Übungen für Jagdschein und Praxis in Deutschland, Österreich und der Schweiz."
        url={`${siteBranding.site}/`} />
      <Head><script key="jagdlatein-organization" type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(siteOrganization).replace(/</g, "\\u003c") }} /></Head>

      <main className={home.main} data-home-platform={native ? "app" : "web"}>
        {native ? <AppHomeStart loggedIn={loggedIn} /> : <div className={home.hero}>
          <p className={home.eyebrow}>Wissen für Revier und Prüfung</p>
          <h1 className={home.title}>
            Jagdlatein
          </h1>

          <p className={home.sub}>
            Jagdschein und Praxis in Deutschland, Österreich und der Schweiz.
          </p>

          <div className={home.account}>
            <Link
              href={loggedIn ? "/lernen" : "/preise"}
              className={home.btnPrimary}
            >
              {loggedIn ? "Weiterlernen" : "Abo ansehen"}
            </Link>

            {loggedIn ? (
              <>
                <Link href="/konto" className={home.btnGhost}>
                  <AppIcon name="account" size={20} />
                  Mein Konto
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className={home.btnGhost}
                >
                  Abmelden
                </button>
              </>
            ) : (
              <Link
                href="/login?next=/"
                className={home.btnGhost}
              >
                Anmelden
              </Link>
            )}
          </div>
          <div className={home.scene} aria-hidden="true">
            <img src="/wildkunde/nachweise-2026/hirsch.jpg" width="1280" height="853" alt="" fetchPriority="high" />
          </div>
        </div>}

        <div className={home.wrap}>
          {!native && <HomeDownloads />}

          <HomeKnowledgeNavigation native={native} />
          <RevierMomentEntry preview={revierMoment} />
          <p className={home.duel}><Link href="/revierduell" prefetch={false}>Revierduell spielen · 7 Fragen</Link></p>

          {!native && <CommunityInvite />}
          <HomeNews initialNews={initialNews} />

          {native && <div className={home.session}>
            {loggedIn
              ? <button type="button" onClick={logout}>Abmelden</button>
              : <Link href="/preise" prefetch={false}>Abo ansehen</Link>}
          </div>}
          <nav className={home.social} aria-label="Jagdlatein folgen">
            <a
              href="https://whatsapp.com/channel/0029VbBQe6jD8SDpuh6q2y2v"
              target="_blank"
              rel="noopener noreferrer"
              className={home.iconButton}
              aria-label="Jagdlatein auf WhatsApp"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="#111"
                aria-hidden="true"
              >
                <path d="M12 2C6.5 2 2 6.3 2 11.7c0 2.1.7 4 2 5.6L2 22l4.9-1.9c1.5.8 3.2 1.2 5 1.2 5.5 0 10-4.3 10-9.7S17.5 2 12 2zm4.6 13.8c-.2.6-1.1 1.1-1.5 1.2-.4.1-.9.1-1.5-.1-.3-.1-.7-.2-1.2-.5-2.1-1-3.4-2.8-3.6-3-.2-.3-.9-1.2-.9-2.3s.6-1.6.8-1.8c.2-.2.4-.3.6-.3h.4c.1 0 .3 0 .4.3.1.3.5 1.3.6 1.4.1.1.1.2 0 .4-.1.2-.2.3-.3.5-.1.1-.2.2-.3.3-.1.1-.2.2-.1.4.1.2.5.8 1.1 1.3.8.7 1.4.9 1.6 1 .2.1.3.1.4 0 .1-.1.5-.6.6-.8.1-.2.3-.2.4-.1.2.1 1.3.6 1.5.7.2.1.3.1.4.2.1.1.1.6-.1 1.2z" />
              </svg>
              WhatsApp
            </a>

            <a
              href="https://www.facebook.com/share/1FRELdRuAP/"
              target="_blank"
              rel="noopener noreferrer"
              className={home.iconButton}
              aria-label="Jagdlatein auf Facebook"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="#111"
                aria-hidden="true"
              >
                <path d="M13.5 22v-9h3l.5-3.5h-3.5V7.3c0-1 .3-1.7 1.8-1.7H17V2.5c-.3 0-1.4-.1-2.6-.1-2.6 0-4.4 1.6-4.4 4.5v2.6H7V13h3v9h3.5z" />
              </svg>
              Facebook
            </a>

            <a
              href="https://instagram.com/jagdlatein"
              target="_blank"
              rel="noopener noreferrer"
              className={home.iconButton}
              aria-label="Jagdlatein auf Instagram"
            >
              <svg
                width="26"
                height="26"
                viewBox="0 0 24 24"
                fill="#111"
                aria-hidden="true"
              >
                <path d="M12 2.2c3.2 0 3.6 0 4.9.1 1.2.1 1.9.3 2.4.5.6.3 1 .6 1.5 1.1.5.5.8.9 1.1 1.5.2.5.4 1.2.5 2.4.1 1.3.1 1.7.1 4.9s0 3.6-.1 4.9c-.1 1.2-.3 1.9-.5 2.4-.3.6-.6 1-1.1 1.5-.5.5-.9.8-1.5 1.1-.5.2-1.2.4-2.4.5-1.3.1-1.7.1-4.9.1s-3.6 0-4.9-.1c-1.2-.1-1.9-.3-2.4-.5-.6-.3-1-.6-1.5-1.1-.5-.5-.8-.9-1.1-1.5-.2-.5-.4-1.2-.5-2.4C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.9c.1-1.2.3-1.9.5-2.4.3-.6.6-1 1.1-1.5.5-.5.9-.8 1.5-1.1.5-.2 1.2-.4 2.4-.5C8.4 2.2 8.8 2.2 12 2.2zm0 3.3a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm7.1-.5a1.5 1.5 0 1 0-3.1 0 1.5 1.5 0 0 0 3.1 0z" />
              </svg>
              Instagram
            </a>
          </nav>
          {!native && <small className={home.credit}>Rothirsch · <a href="https://commons.wikimedia.org/wiki/File:Cervus_elaphus_Luc_Viatour_6.jpg" rel="noreferrer">Luc Viatour</a> (Ausschnitt) · <a href="https://creativecommons.org/licenses/by-sa/3.0/" rel="noreferrer">CC BY-SA 3.0</a></small>}
        </div>
      </main>
    </>
  );
}
