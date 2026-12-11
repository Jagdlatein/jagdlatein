// Display metadata only. These styles never alter, remove or simplify a shape.
// The zoom range is the existing map camera range, not a spatial data limit.
const own = Object.freeze({ strokeWeight: 3, strokeOpacity: 1, fillOpacity: 0.04 });
const active = Object.freeze({ strokeWeight: 4, strokeOpacity: 1, fillOpacity: 0.04 });
const styles = Object.freeze({
  overview: Object.freeze({ active, own,
    official: Object.freeze({ strokeWeight: 0.6, strokeOpacity: 0.65, fillOpacity: 0 }),
    protected: Object.freeze({ strokeWeight: 0.8, strokeOpacity: 0.75, fillOpacity: 0 }),
    reference: Object.freeze({ strokeWeight: 0.8, strokeOpacity: 0.75, fillOpacity: 0 }),
  }),
  regional: Object.freeze({ active, own,
    official: Object.freeze({ strokeWeight: 1.25, strokeOpacity: 0.85, fillOpacity: 0.01 }),
    protected: Object.freeze({ strokeWeight: 1.5, strokeOpacity: 0.9, fillOpacity: 0.04 }),
    reference: Object.freeze({ strokeWeight: 1.5, strokeOpacity: 0.9, fillOpacity: 0.02 }),
  }),
  detail: Object.freeze({ active, own,
    official: Object.freeze({ strokeWeight: 2, strokeOpacity: 1, fillOpacity: 0.025 }),
    protected: Object.freeze({ strokeWeight: 2.25, strokeOpacity: 1, fillOpacity: 0.08 }),
    reference: Object.freeze({ strokeWeight: 2.25, strokeOpacity: 1, fillOpacity: 0.04 }),
  }),
});

export function getRevierBoundaryDisplayTier(zoom) {
  if (typeof zoom !== 'number' || !Number.isFinite(zoom) || zoom < 3 || zoom > 18) return 'overview';
  return zoom < 10 ? 'overview' : zoom < 12 ? 'regional' : 'detail';
}

export function getRevierBoundaryDisplayStyle(role, zoom) {
  const tier = styles[getRevierBoundaryDisplayTier(zoom)];
  return typeof role === 'string' && Object.hasOwn(tier, role) ? tier[role] : null;
}
