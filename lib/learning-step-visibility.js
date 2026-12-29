export function visibleResult(node) {
  return node?.isConnected && !node.closest('[inert], [hidden], [aria-hidden="true"], details:not([open])')
    && !node.ownerDocument.querySelector("[data-single-menu-view]");
}

// A short phone viewport can leave the new heading or its next action behind
// the fixed navigation. Keep a readable position if both are already visible.
export function revealStep(heading, control) {
  const rect = heading.getBoundingClientRect();
  if (rect.bottom <= rect.top) return;
  const viewport = window.visualViewport;
  const top = Math.max(0, viewport?.offsetTop || 0);
  let bottom = Math.min(window.innerHeight, top + (viewport?.height || window.innerHeight));
  const dock = heading.ownerDocument.querySelector('nav[aria-label="Seitennavigation"]')?.getBoundingClientRect();
  if (dock?.top > top && dock.bottom > dock.top && !(dock.right <= rect.left || dock.left >= rect.right)) {
    bottom = Math.min(bottom, dock.top);
  }
  if (bottom > top && (rect.top < top || rect.bottom > bottom || control?.getBoundingClientRect().bottom > bottom)) {
    heading.scrollIntoView?.({ block: "start", behavior: "instant" });
  }
}
