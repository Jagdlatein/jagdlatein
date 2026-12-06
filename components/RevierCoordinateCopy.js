import { useEffect, useRef, useState } from 'react';
import { revierCoordinateText } from '../lib/revier-coordinate-text';

const address = () => typeof window === 'undefined' ? null : window.location?.href ?? null;
const failure = 'Kopieren nicht möglich. Markiere Breite und Länge oben und kopiere sie manuell.';

export default function RevierCoordinateCopy({ record, scopeKey, isCurrent, disabled = false, showCoordinates = true, buttonClassName, actionsClassName, textClassName }) {
  const text = revierCoordinateText(record?.position), path = address();
  const signature = [record, text, scopeKey, path, disabled];
  const identity = useRef(null), mounted = useRef(false), button = useRef(null), latestGuard = useRef(isCurrent), operation = useRef(null);
  if (!identity.current || signature.some((value, index) => !Object.is(value, identity.current.signature?.[index]))) {
    identity.current = { signature }; operation.current = null;
  }
  const origin = identity.current; latestGuard.current = isCurrent;
  const [feedback, setFeedback] = useState(null);
  const visible = feedback?.origin === origin ? feedback : null;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; operation.current = null; }; }, []);
  function current() {
    try {
      if (!mounted.current || button.current?.isConnected !== true || identity.current !== origin || disabled || text === null) return false;
      if (address() !== path) { identity.current = { signature: null }; return false; }
      return typeof isCurrent === 'function' && isCurrent() === true && typeof latestGuard.current === 'function' && latestGuard.current() === true;
    } catch { return false; }
  }
  async function copy() {
    if (!current() || operation.current) return;
    const ticket = {}; operation.current = ticket;
    const owns = () => current() && operation.current === ticket;
    setFeedback({ origin, phase: 'pending' });
    try {
      const clipboard = typeof navigator === 'undefined' ? null : navigator.clipboard;
      const write = clipboard?.writeText;
      if (typeof write !== 'function') { if (owns()) setFeedback({ origin, phase: 'error' }); return; }
      // Reading a browser capability can run a getter. Recheck before writing.
      if (!owns()) return;
      await write.call(clipboard, text);
      if (owns()) setFeedback({ origin, phase: 'success' });
    } catch { if (owns()) setFeedback({ origin, phase: 'error' }); }
    finally {
      if (operation.current === ticket) {
        operation.current = null;
        // Release only this connected owner's busy state, without a stale result.
        if (mounted.current && button.current?.isConnected === true && identity.current === origin)
          setFeedback(previous => previous?.origin === origin && previous.phase === 'pending' ? null : previous);
      }
    }
  }
  if (text === null) return null;
  return <div data-revier-coordinate-copy="">
    {showCoordinates && <p className={textClassName}>Breite, Länge: <span>{text}</span></p>}
    <div className={actionsClassName}><button ref={button} type="button" className={buttonClassName} disabled={disabled || (visible?.phase === 'pending' && operation.current !== null)} onClick={() => void copy()}>Koordinaten kopieren</button></div>
    {visible?.phase === 'success' && <p className={textClassName} role="status">Koordinaten kopiert.</p>}
    {visible?.phase === 'error' && <p className={textClassName} role="alert">{failure}</p>}
  </div>;
}
