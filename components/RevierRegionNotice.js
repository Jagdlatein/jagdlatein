import { getSwissBoundaryRegion } from '../lib/revier-swiss-regions';

// Public destinations only. No third-party content is loaded by these links.
const portals = new Map([
  ['AT:NOE', ['Jagdgebietsfeststellung beim Land', 'https://www.noe.gv.at/noe/Jagd-Fischerei/Jagdgebietsfeststellung.html']],
  ['AT:OOE', ['Jagdgebietsfeststellung beim Land', 'https://www.land-oberoesterreich.gv.at/19724.htm']],
  ['AT:S', ['Geoportal SAGISonline', 'https://www.salzburg.gv.at/sagismobile/sagisonline']],
  ['AT:ST', ['Karte «Wild und Jagd»', 'https://gis.stmk.gv.at/wgportal/atlasmobile/map/Forstwirtschaft%20-%20Landwirtschaft/Wild%20und%20Jagd']],
  ['AT:T', ['Jagdkataster Tirol bei TIRIS', 'https://data-tiris.opendata.arcgis.com/datasets/03cc3376adee48838e99898d4ef8e926_0/explore']],
  ['AT:W', ['Übersichtskarte 2020–2028 (PNG)', 'https://data.wien.gv.at/daten/wms?request=GetMap&version=1.1.1&width=640&height=480&layers=JAGDGEBIETOGD&styles=&format=image/png&bbox=-11179,331050,18258,353820&srs=EPSG:31256']],
  ['DE:BW', ['Landesinfo zum Wildtierportal', 'https://mlr.baden-wuerttemberg.de/de/unsere-themen/wald-und-naturerlebnis/wildtiere-und-jagd/wildtierportal/']],
  ['DE:BY', ['Oberste Jagdbehörde', 'https://www.stmwi.bayern.de/jagd-forst/oberste-jagdbehoerde/']],
  ['DE:BE', ['Daten zu Berliner Jagdflächen', 'https://www.berlin.de/sen/uvk/natur-und-gruen/jagd-und-wildtiere/jagdwesen-in-berlin/jagdflaechen/']],
  ['DE:BB', ['Verzeichnis der unteren Jagdbehörden', 'https://service.brandenburg.de/service/de/adressen/weitere-verzeichnisse/verzeichnisliste/~jagdbehoerden-untere']],
  ['DE:HB', ['Jagd-Informationssystem der Stadt Bremen', 'https://www.geo.bremen.de/jagd-informationssystem-14332']],
  ['DE:HH', ['Jagdbezirke mit Link zur Übersichtskarte', 'https://www.hamburg.de/politik-und-verwaltung/behoerden/bukea/themen/agrarwirtschaft/jagd/jagdbezirke-179514']],
  ['DE:MV', ['Landesinfo zum Jagdwesen', 'https://land-mv.de/thema/forst-jagd-fischerei']],
  ['DE:SL', ['Jagdbehörde im Regionalverband Saarbrücken', 'https://www.regionalverband-saarbruecken.de/ordnungsamt/jagd-und-waffenbehoerde/jagdrecht']],
  ['DE:ST', ['Landesinfo zu Forst und Jagd', 'https://mwl.sachsen-anhalt.de/forsten']],
  ['DE:SH', ['Landesinfo zu Jagd und Jagdrecht', 'https://www.schleswig-holstein.de/DE/fachinhalte/W/wald/jagd']],
  ['DE:TH', ['Jagdauskunft der Stadt Gera', 'https://www.gera.de/serviceportal/jagdangelegenheiten-allgemeine-auskunft-erhalten-l354934']],
]);

function Link({ href, children }) {
  return <a href={href} rel="noopener noreferrer" target="_blank">{children}</a>;
}

function ViewCredit({ country }) {
  if (country === 'CH') return <Link href="https://www.swisstopo.admin.ch/de/kantons-bezirks-gemeindegrenzen">©swisstopo</Link>;
  if (country === 'AT') return <>
    <Link href="https://data.bev.gv.at/geonetwork/srv/api/records/2d7b8f24-deb9-42eb-82f2-c7c1c7ff7075">© BEV · VGD 01.04.2026</Link>{' · '}
    <Link href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>
  </>;
  if (country === 'DE') return <>
    © <Link href="https://www.bkg.bund.de">BKG</Link> (2026){' '}
    <Link href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</Link>{' · '}
    <Link href="https://sgx.geodatenzentrum.de/web_public/gdz/datenquellen/datenquellen_vg_nuts.pdf">Datenquellen</Link>
  </>;
  return null;
}

export default function RevierRegionNotice({ country, region, name, className }) {
  const swiss = country === 'CH' && getSwissBoundaryRegion(region);
  const [label, url] = (swiss ? [swiss.mapLabel, swiss.mapUrl] : portals.get(country + ':' + region)) || [];
  return <p className={className} role="status">
    Für {name} sind noch keine amtlichen Reviergrenzen {country === 'DE' && (region === 'BB' || region === 'BY') ? 'flächendeckend ' : ''}eingebunden.{' '}
    {country === 'DE' && region === 'BY' && 'In Cham kannst du 294 Reviere auswählen. ↗ öffnet die externe Kreiskarte. '}
    {country === 'DE' && region === 'BW' && '↗ öffnet die externe Karte. Für dein eigenes Revier kannst du unter «Grenze» eine Datei einlesen. '}
    {url && <strong><Link href={url}>{label}</Link></strong>}
    <br /><ViewCredit country={country} /> · Auf Kartenausschnitt reduziert und gerundet.
  </p>;
}
