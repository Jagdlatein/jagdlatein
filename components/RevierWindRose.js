import { formatRevierWeatherNumber } from '../lib/revier-weather-display';

// A direction display, not a frequency chart, compass sensor or weather request.
export default function RevierWindRose({ wind = null, heading = 0, known = true, size = 72, decorative = false }) {
  const orientationKnown = known === true && typeof heading === 'number' && Number.isFinite(heading);
  const mapHeading = orientationKnown ? ((heading % 360) + 360) % 360 : null;
  const direction = wind?.calm === false && Number.isFinite(wind.direction) && wind.direction >= 0 && wind.direction < 360 ? wind.direction : null;
  const active = orientationKnown && direction !== null;
  const state = !orientationKnown ? 'unknown-orientation' : !wind ? 'unloaded' : wind.calm ? 'calm' : direction === null ? 'missing-direction' : 'direction';
  const point = (bearing, radius) => {
    const angle = (bearing - (mapHeading ?? 0)) * Math.PI / 180;
    return [Number((40 + radius * Math.sin(angle)).toFixed(4)), Number((40 - radius * Math.cos(angle)).toFixed(4))];
  };
  const start = active ? point(direction - 16, 21) : null, end = active ? point(direction + 16, 21) : null;
  const origin = active ? point(direction, 21) : null;
  const label = !orientationKnown ? 'Windrose: Kartenausrichtung nicht verfügbar' : !wind ? 'Windrose: keine Windprognose geladen' : wind.calm ? 'Windrose: windstill laut Modellprognose' : direction === null ? 'Windrose: Windrichtung fehlt' : `Windrose: Modellprognose ${formatRevierWeatherNumber(wind.speedKmh)} Kilometer pro Stunde aus ${wind.from || direction + ' Grad'}, kein Livewert`;
  return <svg width={size} height={size} viewBox="0 0 80 80" role={decorative ? undefined : 'img'} aria-hidden={decorative ? 'true' : undefined} aria-label={decorative ? undefined : label} focusable="false" data-revier-windrose="" data-windrose-state={state} data-windrose-heading={mapHeading === null ? 'unknown' : mapHeading}>
    <circle cx="40" cy="40" r="38" fill="#fffdf4" fillOpacity=".97" stroke="#becfbc" strokeWidth="1.5" />
    <circle cx="40" cy="40" r="21" fill="none" stroke="#a6bba6" strokeWidth="1.4" strokeDasharray={orientationKnown ? undefined : '2 4'} />
    {orientationKnown && <>{Array.from({ length: 8 }, (_, index) => { const a = point(index * 45, 14), b = point(index * 45, 17); return <line key={index} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#78947d" strokeWidth="1.2" />; })}{[['N', 0], ['O', 90], ['S', 180], ['W', 270]].map(([name, angle]) => { const position = point(angle, 30); return <text key={name} x={position[0]} y={position[1]} textAnchor="middle" dominantBaseline="central" fill="#173e35" fontSize="10.5" fontWeight={name === 'N' ? '800' : '650'}>{name}</text>; })}</>}
    {active && <><path data-revier-wind-sector="" d={`M ${start.join(' ')} A 21 21 0 0 1 ${end.join(' ')}`} fill="none" stroke="#bb8118" strokeWidth="7" strokeLinecap="round" /><circle data-revier-wind-origin="" cx={origin[0]} cy={origin[1]} r="3.5" fill="#80530c" /></>}
    {!orientationKnown ? <text x="40" y="41" textAnchor="middle" dominantBaseline="central" fill="#637663" fontSize="16" fontWeight="700">?</text> : <circle cx="40" cy="40" r={state === 'calm' ? 4 : 2} fill={state === 'calm' ? 'none' : '#315e47'} stroke="#315e47" strokeWidth="1.5" />}
  </svg>;
}
