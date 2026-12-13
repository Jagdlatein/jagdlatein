import { useEffect, useRef, useState } from 'react';

// The software keyboard can move the visible page again after focus. Only
// scroll the active editor, never the document, map, or the field's contents.
function revealField(panel, field) {
  const box = panel.getBoundingClientRect(), input = field.getBoundingClientRect();
  if (!box.height || !input.height) return;
  const title = panel.querySelector('[data-revier-editor-title]');
  const sticky = title && window.getComputedStyle(title).position === 'sticky';
  const start = sticky ? Math.max(box.top, title.getBoundingClientRect().bottom) : box.top;
  const gap = Math.min(8, Math.max(0, (box.bottom - start - input.height) / 2));
  const top = start + gap, bottom = box.bottom - gap;
  if (bottom <= top) return;
  const delta = input.top < top || input.height > bottom - top ? input.top - top : Math.max(0, input.bottom - bottom);
  if (Math.abs(delta) >= 1) panel.scrollTop += delta;
}

// A tool occupies the visible page above the Revier dock, independently of
// the map footer. No coordinates or user data are read or persisted here.
export default function useRevierPanelViewport(enabled = true, manageInputs = false) {
  const owner = useRef(null);
  const active = enabled === true;
  if (!owner.current || owner.current.enabled !== active) owner.current = { enabled: active };
  const scope = owner.current;
  const [measured, setMeasured] = useState(null);

  useEffect(() => {
    if (!active || typeof window === 'undefined' || typeof document === 'undefined') return;
    let live = true, frame = null, observer = null, dockStyle = null, observedDock = null;
    const viewport = window.visualViewport;
    const current = () => live && owner.current === scope && scope.enabled;
    const frameAPI = typeof window.requestAnimationFrame === 'function';
    const cancelFrame = () => {
      if (frame === null) return;
      if (frameAPI) window.cancelAnimationFrame?.(frame); else window.clearTimeout(frame);
      frame = null;
    };
    let editor = null, editorObserver = null;
    const releaseEditor = () => {
      editorObserver?.disconnect();
      editor?.removeEventListener('toggle', schedule);
      editor?.removeAttribute('data-revier-keyboard');
      editor = null;
    };
    const alignEditor = available => {
      if (!manageInputs) return;
      const field = document.activeElement;
      const typing = field?.matches?.('input:not([type=checkbox],[type=radio],[type=file],[type=range],[type=hidden]),textarea');
      const panel = typing ? field.closest('[data-revier-editor]:not(details:not([open]))') : null;
      if (panel !== editor) {
        // Keep the action buttons still when the user taps one from a field.
        if (!panel && editor?.contains(field) && !editor.matches('details:not([open])') && available <= 420) return;
        releaseEditor();
        if (!panel) return;
        editor = panel;
        if (editor.matches('details')) editor.addEventListener('toggle', schedule);
        if (typeof ResizeObserver === 'function') {
          editorObserver ??= new ResizeObserver(schedule);
          editorObserver.observe(panel);
        }
      }
      if (!panel) return;
      if (available > 420) panel.removeAttribute('data-revier-keyboard');
      else {
        // Below one 56px selector row plus a field, use adjacent columns.
        const layout = available < 128 ? 'short' : 'compact';
        if (panel.getAttribute('data-revier-keyboard') !== layout) panel.setAttribute('data-revier-keyboard', layout);
      }
      revealField(panel, field);
    };
    const measure = (align = false) => {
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
      if (observedDock !== dock) {
        observer?.disconnect(); dockStyle?.disconnect(); observedDock = dock;
        if (dock) {
          observer?.observe(dock);
          // Navigation commits a new bottom inset separately. Moving without
          // changing size does not notify a ResizeObserver.
          if (typeof window.MutationObserver === 'function' && dock.nodeType === 1) {
            dockStyle ??= new window.MutationObserver(schedule);
            dockStyle.observe(dock, { attributes: true, attributeFilter: ['style'] });
          }
        }
      }
      const rect = dock?.getBoundingClientRect?.();
      const dockHeight = Number.isFinite(rect?.height) && rect.height > 0 ? Math.min(Math.max(0, visualEnd - top), rect.height) : 0;
      const dockTop = Number.isFinite(rect?.top) && dockHeight ? rect.top : visualEnd;
      // Nav updates its position in a separate React effect. While that commit
      // is pending, the projected dock edge already protects the visible area.
      // A stale inset can still place the dock at or above the new top.
      const dockEdge = dockTop <= top ? visualEnd : dockTop;
      const end = Math.max(top, Math.floor(Math.min(visualEnd, dockEdge, visualEnd - dockHeight)));
      const style = {
        '--revier-panel-top': `${top}px`,
        '--revier-panel-bottom': `${Math.max(0, Math.ceil(innerHeight - end))}px`,
        '--revier-panel-height': `${Math.max(0, end - top)}px`,
      };
      setMeasured(previous => !current() || previous?.scope === scope && Object.keys(style).every(key => previous.style[key] === style[key]) ? previous : { scope, style });
      if (align) alignEditor(end - top);
    };
    const schedule = () => {
      if (!current() || frame !== null) return;
      const finish = () => { if (!current()) return; frame = null; measure(true); };
      frame = frameAPI ? window.requestAnimationFrame(finish) : window.setTimeout(finish, 0);
    };
    const update = () => {
      if (!current()) return;
      measure();
      schedule();
    };
    update();
    if (manageInputs) {
      document.addEventListener('focusin', schedule);
      document.addEventListener('focusout', schedule);
    }
    window.addEventListener('resize', update);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      live = false; cancelFrame(); observer?.disconnect(); dockStyle?.disconnect();
      releaseEditor();
      if (manageInputs) {
        document.removeEventListener('focusin', schedule);
        document.removeEventListener('focusout', schedule);
      }
      window.removeEventListener('resize', update);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, [active, scope, manageInputs]);

  return active && measured?.scope === scope ? measured.style : {};
}
