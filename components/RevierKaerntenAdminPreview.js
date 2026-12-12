import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import RevierMapCanvas from './RevierMapCanvas';
import useRevierKaerntenMapBoundaries from '../hooks/useRevierKaerntenMapBoundaries';
import { requestRevierSettings } from '../lib/revier-client';
import { getRevierGoogleMapsConfig } from '../lib/revier-google-maps';

const ROUTE = '/admin/revier-kaernten-vorschau';
const territory = Object.freeze({ id: ':admin:kaernten', name: 'Kärnten · Kartenvorschau', country: 'AT', region: 'K', boundary: null, facilities: Object.freeze([]), observations: Object.freeze([]) });
const address = () => typeof window === 'undefined' ? null : window.location.href;
const browserPath = () => typeof window === 'undefined' ? null : window.location.pathname + window.location.search + window.location.hash;
const emptyQuery = value => { try { return !!value && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)) && Reflect.ownKeys(value).length === 0; } catch { return false; } };
const validAccount = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const initial = owner => ({ owner, phase: 'loading', accountKey: null, error: '' });

// This temporary page never mounts MeinRevier, adopts a shape or saves settings.
export default function RevierKaerntenAdminPreview() {
  const router = useRouter(), identity = useRef(null), revision = useRef(0), [, render] = useState(0);
  const raw = address(), route = browserPath();
  const ready = router.isReady === true && router.pathname === ROUTE && router.asPath === route && emptyQuery(router.query) &&
    typeof window !== 'undefined' && window.location.pathname === ROUTE && window.location.search === '';
  const signature = [ready, router.isReady, router.pathname, router.asPath, router.query, raw, revision.current];
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature[index]))) {
    if (identity.current) identity.current.valid = false;
    identity.current = { signature, raw, route, ready, routerReady: router.isReady, routerPathname: router.pathname, routerAsPath: router.asPath, routerQuery: router.query, valid: true, mounted: false, blocked: false, session: null };
  }
  const owner = identity.current, [state, setState] = useState(() => initial(owner)), latest = useRef(null);
  const visible = state.owner === owner ? state : initial(owner);
  latest.current = { owner, state: visible, router };
  const active = () => {
    if (identity.current !== owner || latest.current.owner !== owner || !owner.valid || !owner.mounted || !owner.ready || owner.blocked) return false;
    try {
      const tupleCurrent = value => value?.isReady === owner.routerReady && value?.pathname === owner.routerPathname &&
        value?.asPath === owner.routerAsPath && value?.query === owner.routerQuery && emptyQuery(value.query);
      if (owner.raw !== address() || owner.route !== browserPath() || !tupleCurrent(router) || !tupleCurrent(latest.current.router)) {
        owner.valid = false;
        return false;
      }
      return true;
    } catch { owner.valid = false; return false; }
  };
  function block(message) {
    if (!active()) return;
    owner.blocked = true;
    setState({ owner, phase: 'blocked', accountKey: null, error: message || 'Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.' });
  }
  const googleConfigured = !!getRevierGoogleMapsConfig();
  const catalogue = useRevierKaerntenMapBoundaries({ territory, accountKey: visible.accountKey, origin: owner,
    routePath: owner.route, enabled: googleConfigured && visible.phase === 'ready' && validAccount(visible.accountKey),
    isCurrent: active, onSessionInvalid: block });
  useEffect(() => {
    if (!owner.ready) return;
    const session = {}, controller = new AbortController();
    owner.session = session; owner.mounted = true;
    const ownerCurrent = () => active() && owner.session === session;
    const current = () => ownerCurrent() && !controller.signal.aborted;
    const logout = () => { if (ownerCurrent()) { controller.abort(); block('Deine Anmeldung hat sich geändert. Bitte melde dich erneut an.'); } };
    window.addEventListener('jagdlatein-logout', logout);
    window.addEventListener('jagdlatein-account-deleted', logout);
    let timer, rejectTimeout;
    const deadline = new Promise((_, reject) => { rejectTimeout = reject; });
    timer = setTimeout(() => {
      if (!current()) return;
      rejectTimeout(new Error('Dein Konto antwortet nicht. Bitte erneut versuchen.'));
    }, 10000);
    Promise.race([requestRevierSettings({ signal: controller.signal }), deadline]).then(result => {
      if (!current()) return;
      if (!validAccount(result.accountKey)) throw new Error('Die Anmeldung konnte nicht eindeutig bestätigt werden.');
      setState({ owner, phase: 'ready', accountKey: result.accountKey, error: '' });
    }).catch(error => {
      if (!current()) return;
      if ([401, 403, 409].includes(error?.status)) block(error.message);
      else setState({ owner, phase: 'error', accountKey: null, error: error?.message || 'Dein Konto konnte nicht geladen werden.' });
    }).finally(() => { clearTimeout(timer); if (owner.session === session) controller.abort(); });
    return () => {
      controller.abort(); clearTimeout(timer);
      if (owner.session === session) { owner.mounted = false; owner.session = null; }
      window.removeEventListener('jagdlatein-logout', logout);
      window.removeEventListener('jagdlatein-account-deleted', logout);
    };
  }, [owner]);
  function retryAccount() {
    if (!active() || latest.current.state !== visible || visible.phase !== 'error') return;
    owner.valid = false; revision.current++; render(value => value + 1);
  }
  const status = !ready ? 'Die Vorschau wartet auf die aktuelle Seite.'
    : !googleConfigured ? 'Google Maps ist für diese Vorschau nicht eingerichtet.'
    : visible.error || (visible.phase !== 'ready' ? 'Anmeldung wird geprüft …'
      : catalogue.error || (catalogue.phase === 'ready' ? `${catalogue.data.completeness.ready}/${catalogue.data.completeness.featureCount} Originalflächen darstellbar.`
        : catalogue.progress ? `Kartenstand wird geprüft: ${catalogue.progress.pagesDone}/${catalogue.progress.pagesTotal} Seiten.` : 'Kartenstand wird geladen …'));
  return <main style={{ margin: '0 auto', maxWidth: 1440, padding: '16px 12px' }} data-kaernten-admin-preview="">
    <h1 style={{ fontSize: '1.4rem', margin: '0 0 8px' }}>Kärnten · geschützte Kartenvorschau</h1>
    <p style={{ margin: '0 0 8px' }}>Nur lesen und auf der Karte prüfen. Keine Revierübernahme oder Speicherung.</p>
    <p role={visible.error || catalogue.error ? 'alert' : 'status'} data-kaernten-preview-status="" style={{ margin: '0 0 8px' }}>{status}</p>
    {visible.phase === 'error' && <button type="button" onClick={retryAccount}>Konto erneut prüfen</button>}
    {catalogue.phase === 'error' && visible.phase === 'ready' && <button type="button" onClick={() => { if (active()) void catalogue.reload(); }}>Kartenstand erneut laden</button>}
    {ready && googleConfigured && visible.phase === 'ready' && <div style={{ height: 'calc(100dvh - 12rem)', minHeight: 320 }}>
      <RevierMapCanvas territory={territory} accountKey={visible.accountKey} scopeKey={owner} routePath={owner.route}
        autoOpenConfiguredMap selectionPreview previewGoogleOnly autoLocateGranted={false} showAllAvailableBoundaries={false}
        boundaryCatalogue={catalogue} boundaryCatalogueOrigin={owner} isCurrent={active} onSessionInvalid={block} />
    </div>}
    <p style={{ margin: '8px 0 0' }}><Link href="/mein-revier">Zurück zu Mein Revier</Link></p>
  </main>;
}
