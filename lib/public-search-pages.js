import { siteBranding } from "./brand-config";

// Only public pages with a stand-alone response for an anonymous visitor.
// Home and /app already render their own canonical via Seo.
const layoutPaths = Object.freeze([
  "/preise", "/hilfe", "/news", "/fotohelfer", "/revierduell",
  "/impressum", "/datenschutz",
]);

export const publicSearchPaths = Object.freeze(["/", "/app", ...layoutPaths]);

export function layoutCanonical(pathname) {
  return layoutPaths.includes(pathname) ? siteBranding.site + pathname : null;
}
