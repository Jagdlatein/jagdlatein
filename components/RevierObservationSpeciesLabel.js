import { useEffect, useRef } from "react";

export default function RevierObservationSpeciesLabel({ label, portrait, isCurrent }) {
  const valid = portrait && typeof portrait.slug === "string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(portrait.slug) &&
    portrait.href === `/wildkunde/${portrait.slug}` && typeof portrait.name === "string" && portrait.name.trim();
  const signature = JSON.stringify([label, valid ? portrait.href : null, valid ? portrait.name : null]);
  const identity = useRef({ signature }), mounted = useRef(false), anchor = useRef(null), latestGuard = useRef(isCurrent);
  if (identity.current.signature !== signature) identity.current = { signature };
  const origin = identity.current; latestGuard.current = isCurrent;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  function navigate(event) {
    let current = false;
    try { current = mounted.current && anchor.current?.isConnected === true && identity.current === origin && typeof isCurrent === "function" && isCurrent() === true &&
      typeof latestGuard.current === "function" && latestGuard.current() === true; } catch { current = false; }
    if (!current) event.preventDefault();
  }
  // Pages Router Link still prefetches on hover/touch with prefetch=false.
  return valid ? <a ref={anchor} href={portrait.href} title={`Artenporträt: ${portrait.name}`} onClick={navigate} onAuxClick={navigate}>{label}</a> : label;
}
