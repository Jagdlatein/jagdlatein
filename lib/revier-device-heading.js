// The blue fan represents the top edge of the displayed map. A nearly
// upright or face-down phone has no useful top-edge bearing for this tool.
// W3C Device Orientation §3.1, intrinsic Z-X'-Y'' rotation and Screen Orientation.
const rad = Math.PI / 180;
const wrap = angle => (angle % 360 + 360) % 360;
const quadrant = value => Number.isFinite(value) && Math.abs(value) <= 360 && value % 90 === 0;

export function deviceBearing(event, screenAngle) {
  if (!event || !quadrant(screenAngle)) return null;
  const { beta, gamma } = event;
  if (!Number.isFinite(beta) || !Number.isFinite(gamma) || Math.abs(beta) > 180 || Math.abs(gamma) > 90) return null;
  const b = beta * rad, g = gamma * rad, t = screenAngle * rad;
  if (Math.cos(b) * Math.cos(g) < .5) return null;
  let north;
  if (event.webkitCompassHeading !== undefined) {
    // WebKit reports a clockwise magnetic bearing independently of alpha.
    const { webkitCompassHeading: heading, webkitCompassAccuracy: accuracy } = event;
    if (!Number.isFinite(heading) || heading < 0 || heading >= 360 ||
        (accuracy !== undefined && (!Number.isFinite(accuracy) || accuracy < 0 || accuracy > 45))) return null;
    north = heading;
  } else {
    if (event.absolute !== true || !Number.isFinite(event.alpha) || event.alpha < 0 || event.alpha >= 360) return null;
    north = -event.alpha;
  }
  // Project the current screen's upper edge (sin t, cos t, 0) onto the
  // horizontal plane before rotating it into north-referenced coordinates.
  const x = Math.sin(t) * Math.cos(g);
  const y = Math.cos(t) * Math.cos(b) + Math.sin(t) * Math.sin(b) * Math.sin(g);
  return wrap(north + Math.atan2(x, y) / rad);
}

export function screenBearingOffset(win) {
  const angle = win.screen?.orientation?.angle ?? win.orientation;
  return quadrant(angle) ? wrap(angle) : null;
}
