// Small schematic illustrations. These are original paths, not map tiles.
// Opening the chooser never contacts a provider or reveals a location.
const labels = {
  'google-hybrid': 'Hybrid', 'google-satellite': 'Satellit', 'google-terrain': 'Gelände',
  'google-roadmap': 'Strassen', 'ch-swissimage': 'Luftbild CH', 'at-orthofoto': 'Luftbild AT',
  'de-nrw-dop': 'Luftbild NRW', 'eu-sentinel2021': 'Europa 2021', osm: 'OpenStreetMap', none: 'Nur Grenzen',
};

const valley = 'M-5 19 Q25 18 37 46 T88 55 Q126 34 165 64';
const route = 'M21 105 C37 72 2 74 44 56 S88 58 103 28 S144 27 156 -5';
const outlines = 'M-4 13 26 27 49 9 82 17 84 36 121 42 132 24 166 27 M26 27 13 54 28 73 19 102 M84 36 70 64 80 88 101 100 M121 42 136 62 126 81 162 92 M28 73 48 63 70 64 M80 88 126 81';

function Swatch({ id }) {
  const roads = id === 'google-roadmap' || id === 'osm', hybrid = id === 'google-hybrid';
  const terrain = id === 'google-terrain', empty = id === 'none', wide = id === 'eu-sentinel2021';
  const aerial = !id.startsWith('google-') && !roads && !wide && !empty;
  const land = empty ? '#e9efe4' : terrain ? '#bed59a' : roads ? '#f2eedf' : wide ? '#617b5a' : aerial ? '#889651' : '#526c40';
  return <svg viewBox="0 0 160 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <rect width="160" height="96" fill={land} />
    {empty ? <>
      <path d="M0 24H160M0 48H160M0 72H160M40 0V96M80 0V96M120 0V96" stroke="#cbd8cc" fill="none" />
      <path d={outlines} stroke="#529b8b" fill="none" strokeWidth="2" />
      <path d="M26 27 49 9 82 17 84 36 70 64 48 63 28 73 13 54Z" fill="#f5cb4966" stroke="#ad7607" strokeWidth="4" />
    </> : <>
      <path d="M-8-8H107L96 14 76 19 62 32 32 27 16 6 0 20ZM-8 96V57L28 43 55 59 87 77 75 96ZM107 96L95 73 118 64 144 15 165 7V96Z" fill={roads ? '#a7dba4' : terrain ? '#89bf88' : wide ? '#2e5947' : '#244b36'} />
      {!roads && !terrain && <g opacity=".87">
        <path d="M-4 59 19 49 27 72 4 80ZM46 31 72 21 90 40 50 51ZM108 60 129 18 153 2 147 30 125 63Z" fill={aerial ? '#bca970' : '#768349'} />
        <path d="M24 -4 73 0 57 13 48 9 44 22 31 26ZM64 81L89 60 132 44 137 56 100 73 112 97 76 100Z" fill={wide ? '#8ba886' : '#45663b'} />
        {aerial && <path d="M0 77 159 8M0 90 170 17M11 46 47 103M63 11 92 71M83 5 125 101M101 0 152 91" stroke="#d4cf9b" strokeWidth="1.8" />}
        {wide && <path d="M66 0 123 55 135 44 160 50 160 17 143 23 134 10 114 17 90 0Z" fill="#e0dcc6" />}
      </g>}
      {terrain && <g stroke="#9c7643" strokeWidth="1.4" opacity=".64" fill="none">
        {Array.from({ length: 6 }, (_, i) => <path key={i} transform={`translate(${-4*i} ${-6*i})`} d="M-6 44Q20 50 38 30T81 18Q107 23 113-9" />)}
        {Array.from({ length: 6 }, (_, i) => <ellipse key={i} cx="122" cy="89" rx={14+7*i} ry={7+5*i} transform="rotate(-24 122 89)"/>)}
      </g>}
      <path d={valley} fill="none" stroke={roads || terrain ? '#7bc2dc' : '#34768a'} strokeWidth={wide ? 15 : 6} />
      {(roads || hybrid || terrain) && <>
        <path d="M4 0 27 36 62 50 76 97 M43 -3 72 19 123 24 163 12 M90 42 126 74 168 90" fill="none" stroke="#fff" strokeWidth={roads ? 4 : 1.6}/>
        <path d={route} fill="none" stroke={hybrid ? '#504e35' : '#fff'} strokeWidth="8"/>
        <path d={route} fill="none" stroke={id === 'osm' ? '#e69887' : terrain ? '#ba8056' : '#f8ce5a'} strokeWidth={terrain ? 2 : 4} />
        <circle cx="64" cy="49" r="5" fill={hybrid ? 'white' : '#19694d'} stroke={hybrid ? '#173a24' : 'white'} strokeWidth="2" />
        {hybrid && <path d="M49 35H82M118 64H143" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>}
      </>}
    </>}
  </svg>;
}

export default function RevierMapPreview({ id }) {
  return <><Swatch id={id} /><span>{labels[id]}</span></>;
}
