import { CHAM, MUENSTER, ESSEN, STEINFURT, MAERKISCHER_KREIS, ODENWALDKREIS, WETTERAUKREIS, OSTERHOLZ, regionalSource } from '../lib/revier-regional-sources';

// These notices use the year of the stored snapshot, even when viewed later.
// All link destinations come from the reviewed catalogue, never from a KML.
export function hasDistrictCredit(sourceId) {
  return sourceId === CHAM || sourceId === MUENSTER || sourceId === ESSEN || sourceId === STEINFURT || sourceId === OSTERHOLZ || sourceId === MAERKISCHER_KREIS || sourceId === ODENWALDKREIS || sourceId === WETTERAUKREIS;
}

export default function RevierDistrictCredit({ sourceId }) {
  if (!hasDistrictCredit(sourceId)) return null;
  const source = regionalSource(sourceId);
  if (sourceId === CHAM) {
    return <>© <a href={source.url} target="_blank" rel="noopener noreferrer">Landkreis Cham et al.</a> · bearbeitet durch Jagdlatein · <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">{source.license}</a></>;
  }
  const licence = <a href={source.licenseUrl} target="_blank" rel="noopener noreferrer">dl-de/by-2-0</a>;
  const dataset = <a href={source.url} target="_blank" rel="noopener noreferrer" title={source.title}
    aria-label={source.title + ' · bearbeiteter Datensatz'}>bearbeitet</a>;
  if (sourceId === MUENSTER || sourceId === ESSEN || sourceId === STEINFURT) {
    return <><a href={source.url} target="_blank" rel="noopener noreferrer" aria-label={source.title + ' · bearbeiteter Datensatz'}>{sourceId === STEINFURT ? 'Kreis Steinfurt · Jagdbezirke' : source.title}</a> · Daten geändert durch Jagdlatein · {licence}</>;
  }
  if (sourceId === OSTERHOLZ) {
    return <>© <a href={source.providerUrl} target="_blank" rel="noopener noreferrer">Landkreis Osterholz</a> 2026 ({licence}) · {dataset}</>;
  }
  if (sourceId === ODENWALDKREIS || sourceId === WETTERAUKREIS) {
    return <>Quelle: www.gdi-inspireumsetzer.de - Ein Service der GDI-Südhessen. Datenhaltende Stelle <a href={source.url} target="_blank" rel="noopener noreferrer">{source.area}</a> · bearbeitet durch Jagdlatein, {licence}</>;
  }
  return <>Land NRW – Märkischer Kreis (2026) · {dataset}, {licence}</>;
}
