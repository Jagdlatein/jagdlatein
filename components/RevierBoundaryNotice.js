import { getRevierBoundaryNotices, getRevierBoundaryDateLabel, getRevierBoundaryDateNotice } from '../lib/revier-provenance';
import RevierDistrictCredit, { hasDistrictCredit } from './RevierDistrictCredit';

export default function RevierBoundaryNotice({ source }) {
  const notice = getRevierBoundaryNotices(source);
  if (!notice) return null;
  const dateNotice = getRevierBoundaryDateNotice(notice.sourceId);
  return <div aria-label="Grenzquelle" style={{ fontSize: '.9rem', overflowWrap: 'anywhere', marginBlock: 12 }}>
    <p style={{ marginBlock: 6 }}><strong>{hasDistrictCredit(notice.sourceId) ? <RevierDistrictCredit sourceId={notice.sourceId} /> : notice.attribution}</strong><br />{getRevierBoundaryDateLabel(notice.sourceId)}: {notice.datasetDate} · {notice.changed ? 'Nach Übernahme bearbeitet; keine unveränderte amtliche Geometrie.' : 'Aus dem amtlichen Quelldatensatz übernommen; heute geltende Grenze separat prüfen.'}{dateNotice && <><br />{dateNotice}</>}</p>
    <details><summary>Grenzquelle und Nutzungsbedingungen</summary><p>{notice.description}</p><ul>
      <li><a href={notice.url} target="_blank" rel="noopener noreferrer">{notice.title}</a></li>
      <li><a href={notice.licenseUrl} target="_blank" rel="noopener noreferrer">{notice.license}</a></li>
      {notice.termsUrl !== notice.licenseUrl && <li><a href={notice.termsUrl} target="_blank" rel="noopener noreferrer">Nutzungsbedingungen und Weitergabe</a></li>}
    </ul></details>
  </div>;
}
