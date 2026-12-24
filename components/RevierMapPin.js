'use client';

import { useEffect, useRef, useState } from 'react';
import styles from '../styles/RevierMapCanvas.module.css';

// Only a single, editable pin owns a drag. Keep the preview here so moving a
// finger neither redraws the provider layer nor writes intermediate positions.
export default function RevierMapPin({ point, viewport, frame, scope, record, google, movable, disabled,
  label, description, sighting, children, current, onOpen, onDrop }) {
  const drag = useRef(null), suppressClick = useRef(false);
  const [offset, setOffset] = useState(null);
  function release() {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    active.detach();
    try { active.element.releasePointerCapture?.(active.id); } catch { /* Already lost. */ }
  }
  function cancel() {
    if (!drag.current) return;
    suppressClick.current = true;
    release();
    setOffset(null);
  }
  useEffect(() => {
    setOffset(null);
    return () => { if (drag.current) { suppressClick.current = true; release(); } };
  }, [scope, record, movable, disabled]);

  function start(event) {
    if (drag.current || !movable || disabled || event.button !== 0 || event.isPrimary === false ||
        !Number.isInteger(event.pointerId) || !current()) return;
    const box = frame.current?.getBoundingClientRect();
    if (!(box?.width > 0 && box.height > 0) || ![event.clientX, event.clientY].every(Number.isFinite)) return;
    const element = event.currentTarget, id = event.pointerId;
    try { element.setPointerCapture?.(id); } catch { return; }
    suppressClick.current = false;
    const otherContact = e => { if (e.pointerId !== id) cancel(); };
    const escape = e => { if (e.key === 'Escape') cancel(); };
    window.addEventListener('pointerdown', otherContact, true);
    window.addEventListener('keydown', escape, true);
    window.addEventListener('blur', cancel);
    drag.current = { element, id, box, startX: event.clientX, startY: event.clientY, current, onDrop, point,
      detach() {
        window.removeEventListener('pointerdown', otherContact, true);
        window.removeEventListener('keydown', escape, true);
        window.removeEventListener('blur', cancel);
      } };
  }
  function track(event, end) {
    const active = drag.current;
    if (!active || event.pointerId !== active.id) return;
    const box = frame.current?.getBoundingClientRect();
    if (!box || !active.current() || !active.element.isConnected ||
        ['left', 'top', 'width', 'height'].some(k => box[k] !== active.box[k])) return cancel();
    const dx = event.clientX - active.startX, dy = event.clientY - active.startY;
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return cancel();
    if (Math.hypot(dx, dy) >= 7) suppressClick.current = true;
    if (!end) {
      if (suppressClick.current) setOffset([dx, dy]);
      return;
    }
    release();
    setOffset(null);
    if (!suppressClick.current || Math.hypot(dx, dy) < 7 || !active.current()) return;
    const target = document.elementFromPoint?.(event.clientX, event.clientY);
    if (target && !frame.current?.contains(target)) return;
    active.onDrop([active.point[0] + dx * viewport.width / box.width, active.point[1] + dy * viewport.height / box.height]);
  }
  const stop = event => { if (event.pointerId === drag.current?.id) cancel(); };
  return <button type="button" className={`${styles.marker} ${sighting ? styles.sighting : ''}`}
    data-revier-drag-pin={movable ? 'true' : undefined} data-google-pin={google || undefined}
    data-pin-dragging={offset ? 'true' : undefined}
    style={{ left: `${point[0] / viewport.width * 100}%`, top: `${point[1] / viewport.height * 100}%`,
      ...(offset ? { translate: `${offset[0]}px ${offset[1]}px` } : {}) }}
    disabled={disabled} aria-label={label} aria-description={movable ? description ?? 'Zum Verschieben ziehen oder antippen und «Verschieben» wählen.' : undefined}
    onPointerDown={start} onPointerMove={event => track(event, false)} onPointerUp={event => track(event, true)}
    onPointerCancel={stop} onLostPointerCapture={stop}
    onClick={event => {
      if (suppressClick.current && event.detail !== 0) { event.preventDefault(); return; }
      if (!drag.current) onOpen();
    }}>{children}</button>;
}
