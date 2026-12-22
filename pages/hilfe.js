import Link from "next/link";
import LearningToolLayout from "../components/LearningToolLayout";
import styles from "../styles/Help.module.css";

export default function Hilfe() {
  return <LearningToolLayout title="Hilfe zu Jagdlatein" description="Dein Konto, Lernen und Abo auf PC, Mac, Android, iPhone und iPad." className={styles.help} hideCommunity headingOnly>
    <nav aria-label="Hilfethemen" className={styles.topics}>
      <a href="#anmelden">Anmelden</a>
      <a href="#abo">Abo &amp; Zugang</a>
      <a href="#geraete">Geräte</a>
      <a href="#kurse">Lernen</a>
      <a href="#offline">Offline</a>
      <a href="#aktualisieren">Aktualisieren</a>
      <a href="#community">Chat &amp; Community</a>
      <a href="#kontakt">Kontakt &amp; Daten</a>
      <a href="#wissensquellen">Quellen</a>
    </nav>

    <section id="anmelden" tabIndex={-1}>
      <h2>Wie melde ich mich an?</h2>
      <ol>
        <li>Gib unter „Anmelden oder Konto erstellen“ deine E-Mail-Adresse ein.</li>
        <li>Wähle „Bestätigungscode senden“. Bei einem Tippfehler hilft „E-Mail ändern“.</li>
        <li>Gib den neuesten Code aus deiner E-Mail ein. Er gilt zehn Minuten.</li>
      </ol>
      <p>So meldest du dich an oder bestätigst dein neues Konto. Dein bisheriges Konto bleibt erhalten. Dabei schliesst du kein kostenpflichtiges Abo ab.</p>
      <h3>Kein Code angekommen?</h3>
      <p>Prüfe den Spamordner. Nach einer Minute kannst du für dieselbe Adresse einen neuen Code anfordern. Bei einem Versandfehler versuche es später erneut oder <a href="#kontakt">schreibe uns</a>.</p>
      <p>Steht dort „Testumgebung“? Dafür gelten eigene Konten, getrennt von der öffentlichen App. Beachte den Versandhinweis auf der Anmeldeseite.</p>
      <div className={styles.actions}><Link href="/login?next=%2Fkonto">Zur Anmeldung</Link><Link href="/registrieren?next=%2Fkonto">Konto erstellen</Link></div>
    </section>

    <section id="abo" tabIndex={-1}>
      <h2>Wie bekomme ich Zugang?</h2>
      <p>Öffne „Konto“ und wähle „Abo auswählen und bestätigen“. Auf iPhone und iPad öffnet die App die Apple-Aboübersicht. Auf der Website und unter Android geht es zu PayPal.</p>
      <p>Vor deiner Bestätigung siehst du beim Anbieter den Monatspreis, die Bedingungen und eine mögliche Probezeit. <strong>Dein Abo verlängert sich automatisch, bis du es dort kündigst.</strong></p>
      <div className={styles.actions}><a href="/preise">Aboübersicht öffnen</a></div>
      <h3>PayPal hat noch nicht bestätigt?</h3>
      <p>Wähle „Zugang erneut prüfen“. Das prüft denselben Abschluss. Sobald dein Zugang aktiv ist, kannst du weiterlernen.</p>
      <h3>Apple-Käufe wiederherstellen</h3>
      <p>Öffne „Abo und Käufe“ und wähle „Käufe wiederherstellen“. Melde dich mit dem ursprünglichen Jagdlatein-Konto und dem passenden Apple-Account an.</p>
      <p>Ist die Auswahl gesperrt? Prüfe deine Jagdlatein-Anmeldung. Lade die Übersicht neu, sobald du wieder Internet hast. Du kaufst dabei nichts neu. Abgelaufene oder erstattete Abos verlängern sich dadurch nicht.</p>
      <h3>Abo verwalten oder kündigen</h3>
      <p>Die Abrechnung bleibt beim Anbieter, bei dem du das Abo abgeschlossen hast.</p>
      <ul>
        <li><strong>Apple</strong> · Öffne „Apple-Abos verwalten“ in der App oder „Abonnements“ unter deinem Account in den Apple-Einstellungen. Nach einer Kündigung bleibt dein gültiger Zugang bis zum bestätigten Ende nutzbar.</li>
        <li><strong>PayPal</strong> · Dein auf der Website abgeschlossenes Abo verwaltest du unter „Mein Konto“ oder bei PayPal.</li>
      </ul>
      <div className={styles.actions}><Link href="/konto">Mein Konto öffnen</Link></div>
    </section>

    <section id="geraete" tabIndex={-1}>
      <h2>Brauche ich pro Gerät ein Abo?</h2>
      <p><strong>Nein. Dein bestätigter Lernzugang gilt für dein Jagdlatein-Konto.</strong> Melde dich in jeder App und jedem Browser einzeln mit derselben Jagdlatein-E-Mail an.</p>
      <ul>
        <li><strong>PC und Mac</strong> · Öffne Jagdlatein im Browser. Unter „Konto“ findest du Kurse, Auswertungen und Abo.</li>
        <li><strong>Android, iPhone und iPad</strong> · Nutze die App oder die Website.</li>
      </ul>
      <p>Apple und PayPal haben eigene Anmeldungen. Ihre E-Mail-Adressen dürfen von deiner Jagdlatein-Adresse abweichen. Für einen zugeordneten Kauf brauchst du das ursprüngliche Jagdlatein-Konto.</p>
      <div className={styles.actions}><Link href="/konto">Konto und Abo öffnen</Link><Link href="/meine-kurse">Meine Kurse</Link><Link href="/lernen#lernen-suche">Lerninhalte suchen</Link></div>
    </section>

    <section id="kurse" tabIndex={-1}>
      <h2>Wo lerne ich weiter?</h2>
      <p>In „Meine Kurse“ siehst du deinen Online-Fortschritt. Öffne deinen Kurs mit „Weiterlernen“ oder „Kurs wiederholen“.</p>
      <p>Suche nach einem Thema oder filtere nach Kategorie und Lernstand. Du kannst begonnene, abgeschlossene oder offene Kurse anzeigen. Sortiere alphabetisch oder nach letzter Bearbeitung. „Weitere Kurse anzeigen“ verlängert die Liste.</p>
      <p><strong>„Abgeschlossen“ heisst, dass du alle Fragen beantwortet hast.</strong> Der Balken zeigt, wie viele Quizantworten gespeichert sind. Dein bestes Ergebnis zeigt die Zahl der richtigen Antworten.</p>
      <p>Die Lernsuche findet auch Wildarten, Fachbegriffe, Praxisübungen und Lernwerkzeuge. Mit „Link zu dieser Suche“ kannst du die Suche teilen oder später öffnen. Suchbegriff, Filter und Ergebnisseite bleiben erhalten.</p>
      <div className={styles.actions}><Link href="/meine-kurse">Meine Kurse öffnen</Link><Link href="/lernen#lernen-suche">Alle Lernangebote suchen</Link><Link href="/auswertungen">Auswertungen ansehen</Link></div>
      <h3>Kurz wiederholen</h3>
      <p>„Deine fünf Minuten Wissen“ bietet bis zu acht Kursfragen. Fällige Fehler und Wiederholungen aus deinem Verlauf kommen zuerst. Wähle ein Thema. Nach jeder Antwort kannst du die Erklärung und die passende Lektion öffnen.</p>
      <p>Dein Verlauf beginnt mit den nächsten Antworten aus ausführlichen Kursen und ihren Quizfragen. Er bleibt auf diesem Gerät und wird beim Abmelden gelöscht. Dein gespeicherter Kursabschluss bleibt gleich.</p>
      <div className={styles.actions}><Link href="/lernen/fuenf-minuten">Kurze Wissensrunde öffnen</Link></div>
    </section>

    <section id="offline" tabIndex={-1}>
      <h2>Wie lerne ich ohne Internet?</h2>
      <p>Im <strong>Offline-Lernrucksack</strong> speicherst du verfügbare Kurse auf diesem Gerät. Lade sie auf jedem weiteren Gerät separat herunter.</p>
      <p>Der Lernrucksack prüft zuerst, ob deine App oder dein Browser Downloads unterstützt. Falls das nicht geht, kannst du online weiterlernen.</p>
      <p>Im Paket steht, wie lange du es offline nutzen kannst. Danach ist wieder eine Online-Prüfung nötig. Ein Download ersetzt kein gültiges Abo.</p>
      <div className={styles.actions}><Link href="/lernen/offline-rucksack">Lernrucksack öffnen</Link></div>
    </section>

    <section id="aktualisieren" tabIndex={-1}>
      <h2>Wie lade ich die neue Version?</h2>
      <ul>
        <li><strong>Website</strong> · Speichere offene Eingaben. Unten im „Menü“ siehst du den Stand und „Seite neu laden“. Bei einer anderen veröffentlichten Version erscheint „Neue Version laden“. Erst wenn du darauf tippst, lädt die Seite neu. Gespeicherte Notizen und Downloads bleiben erhalten.</li>
        <li><strong>Installierte App</strong> · Nutze den App Store oder Google Play. Der Stand im Menü gilt nur für die Website.</li>
        <li><strong>Offline-Kurse</strong> · Sie behalten ihren Downloadstand. Wähle im Lernrucksack „Auswahl neu herunterladen“, um neue Kursinhalte zu erhalten.</li>
      </ul>
    </section>

    <section id="community" tabIndex={-1}>
      <h2>Wo stelle ich eine Frage?</h2>
      <p>Tippe unten rechts auf das Jagdlatein-Symbol. Der Chat hilft bei Lernfragen. Bei Rechtsfragen nutzt er deine gewählte Prüfungsregion und zeigt zu belegten Antworten die amtlichen Originalquellen.</p>
      <h3>Mit anderen lernen</h3>
      <ol>
        <li>Öffne unten „Menü“ und „Community durchsuchen“. Dort findest du die Suche und die Wissenskanäle.</li>
        <li>Gib einen Begriff ein. Mit Enter oder „Treffer anzeigen“ schliesst sich das Menü und du siehst die Themen. „Weitere Filter“ grenzt die Suche ein.</li>
        <li>Wähle „Austausch starten“ oder unter einem Beitrag „Antwort schreiben“. Vor deinem ersten Beitrag wählst du einmal deinen öffentlichen Lernnamen.</li>
      </ol>
      <p>Die Moderation prüft neue Themen, Antworten und deinen Lernnamen. Bis zur Freigabe sehen nur du und die Moderation deinen Beitrag. Offene oder nicht freigegebene Beiträge findest du unter „Meine Einreichungen“.</p>
      <p>Die Freigabe betrifft die Community-Regeln. Sie bestätigt keine fachliche Richtigkeit. Prüfe Aussagen anhand verlässlicher Quellen.</p>
      <h3>Beitrag melden oder Nutzer blockieren</h3>
      <p>Öffne beim Beitrag „Beitrag melden oder Nutzer blockieren“ und wähle die passende Aktion. Eine Blockierung hebst du unter „Menü“ → „Community auswählen“ → „Blockierte Nutzer“ auf. Du kannst uns auch per E-Mail kontaktieren.</p>
      <div className={styles.actions}><Link href="/community">Community öffnen</Link></div>
    </section>

    <section id="kontakt" tabIndex={-1}>
      <h2>Wie erreiche ich euch?</h2>
      <p>Schreibe an <a href="mailto:info@jagdlatein.de">info@jagdlatein.de</a>. Was möchtest du öffnen? Welche Meldung erscheint? Nenne bei der iOS-App möglichst auch die App-Version.</p>
      <p><strong>Bitte sende keine Passwörter, Anmeldecodes oder Zahlungsdaten.</strong></p>
      <h3>Konto und persönliche Daten löschen</h3>
      <p>Die Kontolöschung kündigt ein laufendes Apple- oder PayPal-Abo nicht automatisch. Verwalte und kündige es zuvor beim jeweiligen Anbieter. Lokal gespeicherte Daten auf anderen Geräten werden durch die Serverlöschung nicht automatisch entfernt.</p>
      <p>Die direkte Kontolöschung findest du nach ihrer Freischaltung unter „Mein Konto“. Dort bestätigst du deine Anmeldung erneut und die angezeigten Löschhinweise. Du kannst uns auch unter <a href="mailto:info@jagdlatein.de?subject=Kontol%C3%B6schung">info@jagdlatein.de</a> kontaktieren.</p>
      <div className={styles.actions}><Link href="/datenschutz">Datenschutzhinweise</Link></div>
    </section>

    <section id="wissensquellen" tabIndex={-1}>
      <h2>Wie prüft Jagdlatein das Wissen?</h2>
      <p>Wir prüfen neue und überarbeitete Aussagen mit mehreren geeigneten, unabhängigen Fachquellen. Entscheidend ist, was die einzelne Quelle belegt. Zwei Links derselben Organisation zählen nicht als unabhängige Bestätigung. Bei regionalen Rechtsfragen gehört die geltende amtliche Grundlage dazu.</p>
      <p>Bei Fotos und Videos nennen wir Motiv, Urheber und Nutzungsrechte. Wir trennen Beobachtung und Deutung. Bei wissenschaftlichen Zahlen nennen wir Originaldaten, Zeitraum, Einheit und Grenzen der Auswertung. Eine zweite Erklärung ist keine zweite Messung.</p>
      <p>Wir prüfen auch bestehende Inhalte. Das Datum gilt für den jeweiligen Abschnitt. Es sagt nichts über den Prüfstand der gesamten App aus.</p>
      <p>Hast du einen Widerspruch gefunden? Schicke uns die Seite und den Satz an <a href="mailto:info@jagdlatein.de?subject=Hinweis%20zu%20einem%20Lerninhalt">info@jagdlatein.de</a>.</p>
    </section>
  </LearningToolLayout>;
}
