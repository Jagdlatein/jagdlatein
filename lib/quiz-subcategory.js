import { getLearningCategory } from "./learning-categories";
import { learningTopicTree } from "./learning-topic-tree";

// Labels shown BEFORE answering. Bind older questions and exceptions to
// reviewed subjects explicitly. Never infer the species from the answer,
// the wording of an ID, a lesson title or a source.
const questionLabels = {
  Wildkunde: {
    Verdauung: [
      "wissen-ausbau-biologie-verdauungsvergleich-2026-blinddarm-q6",
      "wissen-ausbau-biologie-verdauungsvergleich-2026-blinddarm-q8",
    ],
    Krickente: ["wissen-vertiefung-wild-wasservoegel-jahreslauf-w9"],
    Reiherente: ["wissen-vertiefung-wild-wasservoegel-jahreslauf-w5"],
    Stockente: [
      "wissen-federwild-beobachtung-vogel-q3", "wissen-federwild-beobachtung-vogel-lamellen-funktion",
      "wissen-pruefung-vogelembryo-schlupf-2026-vogelschlupf-q13",
      "wissen-ausbau-federaufbau-funktion-2026-wasserschutz-struktur-pflege",
    ],
    "Gams- & Steinwild": ["wissen-vertiefung-wild-alpine-winterstrategien-a5"],
    Sikawild: ["wissen-vertiefung-wild-hirsche-vergleichen-h3"],
    Rehwild: [
      "wissen-ausbau-jungtiere-beobachten-3", "wissen-vertiefung-wild-hirsche-vergleichen-h5",
      "wissen-vertiefung-wild-hirsche-vergleichen-h7", "DE-wk-rehwild-sprung-51", "JL-102", "JL-1000",
      "JL-1022", "JL-1030", "JL-1041", "JL-1050", "JL-1072", "JL-1100", "JL-1116", "JL-1212", "JL-1221",
      "JL-1235", "JL-1240", "JL-new-0009",
    ],
    Rotwild: [
      "wissen-vertiefung-wild-hirsche-vergleichen-h8",
      "DE-wk-rotwild-zahnpad", "AT-wk-rotwild-laut-06", "CH-wk-hirsch-grandeln-12", "DE-wk-kuh-rotwild-19",
      "DE-wk-rotwild-geburt-52", "CH-wk-schalenwild-abwurf-77", "CH-wk-rotwild-brunftzeit-80", "JL-103",
      "JL-1006", "JL-1020", "JL-1032", "JL-1086", "JL-1092", "JL-1231", "JL-1244", "JL-new-0018",
    ],
    Schwarzwild: [
      "AT-wk-schwarzwild-kennzahl-08", "AT-wk-wildschwein-rotten-70", "DE-wk-schwarzwild-bachen-98", "JL-1003",
      "JL-1013", "JL-1023", "JL-1026", "JL-1036", "JL-1045", "JL-1073", "JL-1083", "JL-1103", "JL-1118", "JL-1226", "JL-1236",
    ],
    Gamswild: [
      "wissen-vertiefung-wild-alpine-winterstrategien-a2", "wissen-gams-steinbock-berg-q4",
      "AT-wk-gams-anpassung", "CH-wk-gams-anpassung", "AT-wk-gams-laute-64", "DE-wk-gams-farbe-100", "JL-1039",
    ],
    Steinwild: [
      "wissen-vertiefung-wild-alpine-winterstrategien-a1", "AT-wk-steinwild-habitat-68", "CH-wk-steingeiss-71",
      "CH-wk-steinwild-sprungkraft-79", "JL-1002", "JL-1054", "JL-1061", "JL-1069", "JL-1098", "JL-1102",
      "JL-1202", "JL-1220",
    ],
    // JL-1093 asks which species. Its original topic names the answer.
    Schalenwild: ["JL-1093"],
    Hirsche: ["JL-1090", "JL-1201", "JL-1211"],
    Federwild: [
      "JL-1019", "JL-1025", "JL-1040", "JL-1055", "JL-1062", "JL-1070",
      "JL-1080", "JL-1105", "JL-1112", "JL-1205", "JL-1223", "JL-1246",
    ],
    Raubwild: ["JL-1007", "JL-1242", "wissen-ausbau-raubwildoekologie-5"],
    Fuchs: ["wissen-vertiefung-wild-kleine-beutegreifer-p9", "DE-wk-fuchs-losung", "DE-wk-fuchs-ranz-04", "JL-1046"],
    Enten: [
      "wissen-federwild-beobachtung-vogel-q1", "wissen-federwild-beobachtung-vogel-q4",
      "wissen-vertiefung-wild-wasservoegel-jahreslauf-w4", "wissen-vertiefung-wild-wasservoegel-jahreslauf-w6",
      "AT-wk-ente-schwimm", "CH-wk-ente-schwimm",
    ],
    Dachs: ["wissen-vertiefung-wild-kleine-beutegreifer-p6", "DE-wk-dachs-spur-05", "DE-wk-dachs-graben-94"],
    Fasan: [
      "wissen-federwild-beobachtung-vogel-q2", "wissen-federwild-beobachtung-vogel-q5", "DE-wk-fasan-henne-14",
      "JL-1234",
    ],
    Feldhase: ["DE-wk-feldhase-ruhe-55", "CH-wk-feldhase-gegner-78", "DE-wk-feldhase-sprung-82"],
    Steinadler: ["CH-wk-steinadler-horste-75", "JL-104"],
    Uhu: ["DE-wk-uhu-jagdzeit-89", "DE-wk-uhu-schwingen-97"],
    Baummarder: ["JL-1015", "JL-1232"],
    Wiederkäuer: ["wissen-ausbau-biologie-verdauungsvergleich-2026-blinddarm-q7", "JL-1016", "JL-1059"],
    Spuren: ["JL-101", "JL-1217"],
    Muffelwild: ["CH-wk-muffel-baercke-11"],
    Hasenspuren: ["DE-wk-schneehase-wechsel-16"],
    Birkwild: ["DE-wk-birkhahn-balz-17"],
    Wildkatze: ["DE-wk-wildkatze-schwanz-18"],
    Biber: ["DE-wk-biber-spuren-54"],
    Marder: [
      "wissen-vertiefung-wild-kleine-beutegreifer-p3", "wissen-vertiefung-wild-kleine-beutegreifer-p4",
      "DE-wk-marderbaue-56",
    ],
    Wildkaninchen: ["DE-wk-wildkaninchen-bau-57"],
    Schreiadler: ["DE-wk-schreiadler-58"],
    Waschbär: ["DE-wk-waschbaer-nahrung-59"],
    Schwarzstorch: ["DE-wk-schwarzstorch-60"],
    Habicht: ["AT-wk-habicht-jagdweise-61"],
    Alpenhase: ["AT-wk-alpenhase-farbe-62"],
    Nahrung: ["AT-wk-aasfresser-63"],
    Murmeltier: [
      "wissen-vertiefung-wild-alpine-winterstrategien-winterschlaf-regelung",
      "wissen-vertiefung-wild-alpine-winterstrategien-winterschlaf-unterbrechung", "AT-wk-murmeltier-winter-66",
    ],
    Alpenschneehuhn: ["AT-wk-schneehuhn-tarnung-67"],
    "Europäischer Aal": ["AT-wk-aalweibchen-69"],
    Luchs: ["CH-wk-luchs-jagdweise-72"],
    Auerochse: ["CH-wk-auerochse-73"],
    Fischotter: ["CH-wk-fischotter-nahrung-74"],
    Marderhund: ["DE-wk-marderhund-83"],
    Mäusebussard: ["DE-wk-bussard-86"],
    Damwild: ["wissen-vertiefung-wild-hirsche-vergleichen-h4", "DE-wk-damhirsch-87"],
    Feldlerche: ["DE-wk-lerche-90"],
    Höckerschwan: ["DE-wk-schwan-federn-92"],
    Turteltaube: ["DE-wk-turteltaube-93"],
    Graureiher: ["DE-wk-fischreiher-95"],
    Kormoran: ["DE-wk-kormoran-96"],
    Steinmarder: ["JL-105"],
  },
  Jagdrecht: {
    Jagdausübung: ["DE-recht-traeger", "DE-recht-hege", "AT-recht-jagdkarte", "JL-111", "JL-1243"],
    Waffenrecht: ["DE-recht-aufbewahrung"],
    Wildbrethygiene: ["DE-hygiene-trichinen"],
    Zuständigkeiten: ["AT-recht-landesrecht", "CH-recht-ebene", "JL-110", "JL-new-0002"],
    Schonzeiten: ["AT-recht-schonzeiten", "CH-recht-schonzeiten"],
    Jagdsysteme: ["CH-recht-system", "JL-112", "JL-113", "JL-new-0004"],
    Abschussplanung: ["JL-new-0003"],
  },
  "Waffen & Sicherheit": {
    Sicherheit: ["DE-ws-safety-muendung", "AT-ws-safety", "CH-ws-safety", "JL-1114", "JL-1213"],
    Munition: ["DE-ws-flintenlaufgeschoss", "AT-ws-flg", "CH-ws-flg", "AT-ws-kaliber-rehwild", "JL-108", "JL-1005", "JL-1024", "JL-1091"],
    "Optik & Visierung": ["DE-ws-zielfernrohr-parallaxe", "CH-ws-parallaxe", "JL-1038"],
    Schalldämpfer: ["JL-107", "JL-1104", "JL-1245"],
    Waffenteile: ["JL-109", "JL-1031", "JL-1063", "JL-1071"],
    Ballistik: ["JL-1206", "JL-1233", "JL-new-0001"],
  },
  "Natur & Revier": {
    "Lebensräume & Revierpflege": [
      "DE-hege-biotope", "AT-hege-biotope", "CH-hege-biotope", "JL-122", "JL-1011", "JL-1018", "JL-1049",
      "JL-1067", "JL-1079", "JL-1089", "JL-1099", "JL-1241", "JL-new-0013",
    ],
    "Wald & Wild": ["DE-hege-verbiss", "JL-1075", "JL-1227"],
    Niederwild: ["JL-123", "JL-1037", "JL-1057", "JL-1107"],
    Bodenbrüter: ["JL-1028", "JL-1119", "JL-1225", "JL-new-0017"],
    Boden: ["JL-1085", "JL-1097"],
    Hege: ["AT-hege-fuettern", "CH-hege-fuettern", "JL-120"],
  },
  Hundewesen: {
    Jagdhundearbeit: ["DE-hund-brauchbarkeit", "AT-hund-nachsuchen", "CH-hund-nachsuchen", "JL-115", "JL-116", "JL-new-0014"],
    Hundeführung: ["DE-hund-fuehrung", "AT-hund-fuehrung", "CH-hund-fuehrung"],
    Nachsuche: ["JL-114", "JL-new-0005"],
  },
  "Wildbret & Gesundheit": {
    Wildbrethygiene: ["DE-hygiene-kuehlung", "AT-hygiene-aufbrechen", "CH-hygiene-aufbrechen", "JL-117", "JL-new-0007"],
    Kühlung: ["JL-1109", "JL-1208", "JL-1216", "JL-new-0020"],
  },
  "Prüfung & Sprache": {
    Jägersprache: ["JL-1068", "JL-1094", "JL-1101", "JL-1204", "JL-1214", "JL-1224", "JL-new-0008", "JL-new-0019"],
  },
};

// Keep the group for comparisons and identification tasks. Single-species
// courses and dedicated lessons get the narrower subject where it is safe.
const wildlifeCourses = {
  "wissen-rehwild-jahreslauf": "Rehwild",
  "wissen-rehwild-milchpraemolar-2026": "Rehwild",
  "wissen-rotwild-sozialverhalten": "Rotwild",
  "wissen-rotwild-stimme-formanten-2026": "Rotwild",
  "wissen-schwarzwild-lebensweise": "Schwarzwild",
  "wissen-vertiefung-wild-schwarzwild-fortpflanzung": "Schwarzwild",
  "wissen-biber-schneidezaehne-2026": "Biber",
  "wissen-gams-steinbock": "Gams- & Steinwild",
  "wissen-ausbau-hasenartige": "Feldhase & Wildkaninchen",
  "wissen-ausbau-raubwildoekologie": "Raubwild",
  "wissen-ausbau-jungtiere-beobachten": "Jungtiere",
  "wissen-vertiefung-populationsoekologie": "Wildbestände",
  "wissen-vertiefung-wild-alpine-winterstrategien": "Alpine Wildarten",
  "wissen-vertiefung-wild-hirsche-vergleichen": "Hirsche",
  "wissen-vertiefung-wild-kleine-beutegreifer": "Kleine Beutegreifer",
  "wissen-vertiefung-wild-huehner-nachwuchs": "Hühnervögel",
  "wissen-vertiefung-wild-wasservoegel-jahreslauf": "Wasservögel",
  "wissen-vertiefung-saeugerohr-gleichgewicht-round6-2026": "Gehör & Gleichgewicht",
  "wissen-pruefung-schilddruese-round5-2026": "Schilddrüse",
  "wissen-pruefung-blutstillung-round4-2026": "Blutstillung",
  "wissen-pruefung-milchbildung-round4-2026": "Milchbildung",
  "wissen-pruefung-vogelniere-salz-round4-2026": "Körperfunktionen der Vögel",
  "wissen-pruefung-keimdruesen-zyklus-round3-2026": "Fortpflanzung",
  "wissen-pruefung-leber-galle-round3-2026": "Leber & Galle",
  "wissen-pruefung-saeugeratmung-round2-2026": "Atmung der Säugetiere",
  "wissen-pruefung-nervensystem-round2-2026": "Nervensystem",
  "wissen-pruefung-vogelembryo-schlupf-2026": "Entwicklung im Ei",
  "wissen-ausbau-koerperfunktion-kreislauf-2026": "Kreislauf",
  "wissen-ausbau-koerperfunktion-niere-2026": "Nierenfunktion",
  "wissen-ausbau-koerperfunktion-genetik-2026": "Vererbung",
  "wissen-ausbau-biologie-wiederkaeuer-2026": "Wiederkäuer",
  "wissen-ausbau-biologie-verdauungsvergleich-2026": "Verdauung",
  "wissen-ausbau-biologie-vogelkoerper-2026": "Körperbau der Vögel",
  "wissen-ausbau-biologie-fortpflanzung-2026": "Fortpflanzung",
  "wissen-ausbau-wildtiergenetik-2026": "Wildtiergenetik",
  "wissen-ausbau-federaufbau-funktion-2026": "Vogelgefieder",
  "wissen-ausbau-zahnalter-beweisgrenzen-2026": "Zahnalter",
  "wissen-vertiefung-geweih-horn-gewebe-2026": "Geweih & Horn",
};

const wildlifeLessons = {
  "wissen-ausbau-biologie-fortpflanzung-2026": { rehdiapause: "Rehwild" },
  "wissen-ausbau-biologie-verdauungsvergleich-2026": { blinddarm: "Feldhase", schweinemagen: "Schweine", kropfmilch: "Tauben" },
  "wissen-ausbau-raubwildoekologie": { fuchs: "Fuchs", dachs: "Dachs", marder: "Marder" },
  "wissen-vertiefung-wild-huehner-nachwuchs": { feldhuehner: "Fasan", auerwald: "Auerwild", "auerhuhn-zehenstifte": "Auerwild", birkmosaik: "Birkwild" },
};

// These questions use the law pool even when the parent course belongs
// to another branch of the learning menu.
const lawCourses = {
  "wissen-waffensicherheit": "Sicherheit",
  "wissen-ausbau-wildkameras": "Wildkameras & Datenschutz",
  "wissen-vertiefung-wildbret-hygienekette": "Wildbrethygiene",
  "wissen-vertiefung-verantwortung-fundtiere": "Fundtiere",
  "wissen-ausbau-revierpraxis-ansitzeinrichtungen-2026": "Ansitzeinrichtungen",
  "wissen-ausbau-revierpraxis-beschuss-kennzeichnung-2026": "Beschuss & Kennzeichnung",
  "wissen-ausbau-revierpraxis-blei-wildbret-2026": "Wildbret",
};

const byQuestion = new Map();
const byCourse = new Map();
const labels = new Map();
for (const { categorySlug, groups } of learningTopicTree) {
  const category = getLearningCategory(categorySlug).title;
  const approved = new Set();
  labels.set(category, approved);
  for (const group of groups) {
    approved.add(group.title);
    for (const id of group.moduleIds) byCourse.set(id, { category, label: group.title });
  }
  for (const [label, ids] of Object.entries(questionLabels[category] || {})) {
    approved.add(label);
    for (const id of ids) byQuestion.set(id, { category, label });
  }
}
for (const label of Object.values(wildlifeCourses)) labels.get("Wildkunde").add(label);
for (const lessons of Object.values(wildlifeLessons)) {
  for (const label of Object.values(lessons)) labels.get("Wildkunde").add(label);
}
for (const label of Object.values(lawCourses)) labels.get("Jagdrecht").add(label);

// A stored round only exposes a known category/label pair. Never upgrade
// a saved question from the live bank or send lesson metadata to the client.
export function validQuizSubcategory(category, label) {
  return labels.get(category)?.has(label) ? label : null;
}

export function quizSubcategory(question, category, courseId) {
  if (!question || !category) return null;
  const single = byQuestion.get(question.id);
  if (single) return single.category === category ? single.label : null;

  // Daily review supplies the course and lesson together as an internal link.
  const href = question.learningHref ?? question.href;
  const match = typeof href === "string" && /^\/kurse\/([a-z0-9-]+)(?:#lesson-((?:[a-z0-9-]|%[a-fA-F0-9]{2})+))?$/.exec(href);
  const id = courseId ?? match?.[1];
  const course = byCourse.get(id);
  if (!course) return null;
  if (category === "Jagdrecht" && Object.hasOwn(lawCourses, id)) return lawCourses[id];
  if (course.category !== category) return null;
  if (category === "Wildkunde") {
    const lessonId = question.lessonId ?? match?.[2];
    const lessons = wildlifeLessons[id];
    if (lessons && Object.hasOwn(lessons, lessonId)) return lessons[lessonId];
    if (wildlifeCourses[id]) return wildlifeCourses[id];
  }
  return course.label;
}
