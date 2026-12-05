import { useEffect, useRef, useState } from 'react';

// Reserve the actual selector, independently of the visible viewport/dock bounds.
// The small initial reserve prevents a tool covering it before the first measure.
export default function useRevierSelectionHeader(header, enabled) {
  const owner = useRef(null);
  if (!owner.current || owner.current.enabled !== enabled) owner.current = { enabled };
  const scope = owner.current;
  const [measurement, setMeasurement] = useState(null);
  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || !header.current) return;
    let live = true, frame = null;
    const element = header.current, viewport = window.visualViewport;
    const current = () => live && owner.current === scope && header.current === element;
    const measure = () => {
      if (!current() || viewport && Number.isFinite(viewport.scale) && Math.abs(viewport.scale - 1) > 0.01) return;
      const height = element.getBoundingClientRect().height;
      if (!Number.isFinite(height) || height <= 0) return;
      const available = Number.isFinite(viewport?.height) && viewport.height > 0 ? viewport.height : window.innerHeight;
      const reserve = Math.min(4096, Math.ceil(height) + 24, Number.isFinite(available) && available > 0 ? Math.max(0, Math.floor(available)) : 4096);
      setMeasurement(previous => previous?.scope === scope && previous.height === reserve ? previous : { scope, height: reserve });
    };
    const schedule = () => {
      measure();
      if (!current() || frame !== null || typeof window.requestAnimationFrame !== 'function') return;
      frame = window.requestAnimationFrame(() => { frame = null; if (current()) measure(); });
    };
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(element); schedule();
    window.addEventListener('resize', schedule); viewport?.addEventListener('resize', schedule); viewport?.addEventListener('scroll', schedule);
    return () => { live = false; if (frame !== null) window.cancelAnimationFrame?.(frame); observer?.disconnect(); window.removeEventListener('resize', schedule); viewport?.removeEventListener('resize', schedule); viewport?.removeEventListener('scroll', schedule); };
  }, [enabled, scope, header]);
  return !enabled ? 0 : measurement?.scope === scope ? measurement.height : 80;
}
