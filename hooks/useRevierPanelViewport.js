import { useEffect, useRef, useState } from 'react';

// A tool occupies the visible page above the Revier dock, independently of
// the map footer. No coordinates or user data are read or persisted here.
export default function useRevierPanelViewport(enabled = true) {
  const owner = useRef(null);
  const active = enabled === true;
  if (!owner.current || owner.current.enabled !== active) owner.current = { enabled: active };
  const scope = owner.current;
  const [measured, setMeasured] = useState(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof document === 'undefined') return;
    let live = true, frame = null, observer = null, observedDock = null;
    const viewport = window.visualViewport;
    const current = () => live && owner.current === scope && scope.enabled;
    const frameAPI = typeof window.requestAnimationFrame === 'function';
    const cancelFrame = () => {
      if (frame === null) return;
      if (frameAPI) window.cancelAnimationFrame?.(frame); else window.clearTimeout(frame);
      frame = null;
    };
    const measure = () => {
      if (!current()) return;
      const innerHeight = window.innerHeight;
      if (!Number.isFinite(innerHeight) || innerHeight <= 0) return;
      // Browser page magnification is not a keyboard transition. Preserve the
      // last valid bounds until an unscaled viewport is reported again.
      if (viewport && (viewport.scale !== undefined && (!Number.isFinite(viewport.scale) || Math.abs(viewport.scale - 1) > 0.01))) return;
      const height = viewport?.height ?? innerHeight, offset = viewport?.offsetTop ?? 0;
      if (!Number.isFinite(height) || height <= 0 || !Number.isFinite(offset) || offset < 0) return;
      const top = Math.min(innerHeight, Math.ceil(offset));
      const visualEnd = Math.min(innerHeight, offset + height);
      const dock = document.querySelector('[data-revier-navigation]');
      if (!observer && dock && typeof ResizeObserver === 'function') observer = new ResizeObserver(update);
      if (observer && observedDock !== dock) {
        observer.disconnect(); observedDock = dock;
        if (dock) observer.observe(dock);
      }
      const rect = dock?.getBoundingClientRect?.();
      const dockHeight = Number.isFinite(rect?.height) && rect.height > 0 ? Math.min(Math.max(0, visualEnd - top), rect.height) : 0;
      const dockTop = Number.isFinite(rect?.top) && dockHeight ? rect.top : visualEnd;
      // Nav updates its position in a separate React effect. While that commit
      // is pending, the projected dock edge already protects the visible area.
      const end = Math.max(top, Math.floor(Math.min(visualEnd, dockTop, visualEnd - dockHeight)));
      const style = {
        '--revier-panel-top': `${top}px`,
        '--revier-panel-bottom': `${Math.max(0, Math.ceil(innerHeight - end))}px`,
        '--revier-panel-height': `${Math.max(0, end - top)}px`,
      };
      setMeasured(previous => !current() || previous?.scope === scope && Object.keys(style).every(key => previous.style[key] === style[key]) ? previous : { scope, style });
    };
    const update = () => {
      if (!current()) return;
      measure();
      if (frame !== null) return;
      const finish = () => { if (!current()) return; frame = null; measure(); };
      frame = frameAPI ? window.requestAnimationFrame(finish) : window.setTimeout(finish, 0);
    };
    update();
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      live = false; cancelFrame(); observer?.disconnect();
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, [active, scope]);

  return active && measured?.scope === scope ? measured.style : {};
}
