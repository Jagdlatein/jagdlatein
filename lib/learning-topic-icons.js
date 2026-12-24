// Group IDs are unique within their category in learning-topic-tree.js.
const topicIcons = {
  wildkunde: {
    schalenwild: "deer",
    "hasen-raubsaeuger": "paw",
    federwild: "feather",
    "koerperbau-atmung": "eye",
    "organe-stoffwechsel": "health",
    "fortpflanzung-vererbung": "dna",
    "bestaende-beobachtung": "binoculars",
  },
  "waffen-sicherheit": {
    sicherheitsgrundlagen: "shield",
    "training-aufsicht": "target",
    "pflege-kennzeichnung": "lock",
    "persoenlicher-schutz": "eye",
    "optik-beobachtungsgrenzen": "binoculars",
  },
  jagdpraxis: {
    "ansitz-pirsch": "practice",
    jagdorganisation: "community",
    "meldung-nachsuche-notruf": "alert",
    "gelaende-wetter-orientierung": "compass",
    ansitzeinrichtungen: "home",
    "sehen-beobachten": "eye",
  },
  "natur-revier": {
    "spuren-beobachtung": "paw",
    "biotopverbund-pflege": "leaf",
    "gewaesser-feuchtgebiete": "waves",
    "insekten-pflanzenspuren": "bug",
    "wald-wild-mikrohabitate": "tree",
    "wetter-orientierung": "wind",
  },
  hundewesen: {
    "rassen-arbeitsgruppen": "paw",
    "lernen-ausbildung": "book",
    "nasenarbeit-nachsuche": "search",
    "koerper-sinne": "health",
    "alltag-wohlbefinden": "home",
  },
  "wildbret-gesundheit": {
    "hygiene-rueckverfolgbarkeit": "progress",
    "qualitaet-lagerung": "cube",
    "erreger-untersuchungen": "search",
    "wildkrankheiten-biosicherheit": "health",
    "lebensmitteleigenschaften-belastungen": "droplet",
    "zecken-vorsorge": "alert",
  },
  jagdrecht: {
    "berechtigung-dach": "journal",
    "rechtsquellen-fallpruefung": "law",
    "arten-schutzgebiete": "leaf",
    "verantwortung-datenschutz": "lock",
  },
  "pruefung-sprache": {
    jaegersprache: "book",
    "lernmethoden-wiederholung": "progress",
    pruefungsfaelle: "help",
    "grundwissen-rechnen": "chart",
  },
  "wald-pflanzen": {
    "baeume-straeucher": "tree",
    "blaetter-pflanzenfamilien": "leaf",
    "pflanzenbau-vermehrung": "sprout",
    "moose-farne-pilze-flechten": "mushroom",
    "waldentwicklung-jahreslauf": "calendar",
  },
  "landwirtschaft-lebensraeume": {
    "feldfruechte-pflanzenentwicklung": "wheat",
    "boden-wasserhaushalt": "droplet",
    "hecken-feldraine-bluehflaechen": "sprout",
    "bewirtschaftung-wildtierrettung": "deer",
    "flussbett-sedimente": "waves",
  },
  "ausruestung-technik": {
    "karten-gps-orientierung": "foldedMap",
    "bekleidung-einsatzreserven": "practice",
    "wildkameras-daten": "camera",
    "optik-licht-schall": "sound",
    wetterdaten: "wind",
    "energie-material": "bolt",
  },
  "tierschutz-verantwortung": {
    "entscheidungen-dialog": "shield",
    "fundtiere-wildunfaelle": "alert",
    "tierbewegungen-verbindungen": "paw",
    "nacht-vogelschutz": "moon",
  },
};

export function learningTopicIcon(categorySlug, groupId) {
  if (!Object.hasOwn(topicIcons, categorySlug)) return categorySlug;
  const groups = topicIcons[categorySlug];
  return Object.hasOwn(groups, groupId) ? groups[groupId] : categorySlug;
}
