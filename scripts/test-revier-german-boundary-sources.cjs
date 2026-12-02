// Public catalogue identities and synthetic geometry/transport fixtures only.
// No provider, SDK, account, GPS or database is contacted.
const test = require('node:test'), assert = require('node:assert/strict');
const { createLoader } = require('./helpers/project-module.cjs');
const NI_IDENTITIES = [
  [
    "JAGDBEZIRKE_0",
    "Nr. 9 Godensholt - Rothenmethen",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_1",
    "Nr. 8 Godensholterfeld",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_2",
    "Nr. 1 Espern",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_3",
    "Nr. 2 Augustfehn",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_4",
    "Nr. 6 Hengstforderfeld",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_5",
    "Nr. 3 Hengstforde",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_6",
    "Nr. 5 Tange",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_7",
    "Nr. 1 Fintlandsmoor",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_8",
    "Nr. 2 Westerscheps",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_9",
    "E. Nr. 19 Budden",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_10",
    "Nr. 3 Osterscheps",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_11",
    "Nr. 4 Holttange",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_12",
    "Nr. 5 Gählwischen",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_13",
    "Nr. 6 Brannen",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_14",
    "Nr. 7 Süddorf",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_15",
    "Nr. 13 Nord - Edewecht",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_47",
    "Nr. 8 Westerstederfeld",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_16",
    "Nr. 12 Jeddeloh",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_17",
    "Nr. 8 Husbäke",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_18",
    "Nr. 9 Langendamm",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_19",
    "Nr. 10 Klein Scharrel",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_20",
    "Nr. 11 Kleefeld",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_21",
    "E. Staatsforst Wildenloh",
    "Edewecht",
    "6"
  ],
  [
    "JAGDBEZIRKE_22",
    "Nr. 13 Petersfehn I",
    "Bad Zwischenahn",
    "10"
  ],
  [
    "JAGDBEZIRKE_23",
    "Nr. 12 Petersfehn II",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_24",
    "Nr. 9 Kayhauser Moor",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_25",
    "Nr. 8 Ekern",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_26",
    "E. Nr. 8 Woltmann",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_27",
    "E. Dänikhorster Moor",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_28",
    "E. Nr. 11 Golfplatz am Meer",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_29",
    "Nr. 4 Langebrügge",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_30",
    "E. Nr. 4 Döpker",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_31",
    "Nr. 2 Aschhausen",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_32",
    "Nr. 10 Aschhauserfeld - Haarenstroth",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_33",
    "Nr. 11 Westerholtsfelde",
    "Bad Zwischenahn",
    "10"
  ],
  [
    "JAGDBEZIRKE_34",
    "E. Staatsforst Bloh",
    "Bad Zwischenahn",
    "10"
  ],
  [
    "JAGDBEZIRKE_35",
    "Nr. 14 Ofen",
    "Bad Zwischenahn",
    "10"
  ],
  [
    "JAGDBEZIRKE_36",
    "Nr. 3 Helle - Meyerhausen",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_37",
    "E. Nr. 9 Baasen",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_38",
    "Nr. 20 Karlshof",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_39",
    "Nr. 21 Ocholt - Lindenerfeld",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_40",
    "E. Nr. 10 Zu Jeddeloh",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_41",
    "Nr. 19 Howiek - Ollenharde",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_42",
    "E. Nr. 5 Ohlroggen",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_43",
    "Nr. 18 Torsholt",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_44",
    "E. Staatsforst Südholt",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_45",
    "E. Nr. 11 Kreye",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_46",
    "Nr. 17 Seggern - Mansie",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_48",
    "Nr. 7 Ihausen",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_49",
    "Nr. 6 Hollwegerfeld",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_50",
    "Nr. 4 Kielburg",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_51",
    "E. Nr. 13 Giesmann",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_52",
    "Nr. 3 Hollriede",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_53",
    "Nr. 1 Tarbarg",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_54",
    "Nr. 2 Halsbek - Eggeloge",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_55",
    "Nr. 10 Burgforde",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_56",
    "E. Nr. 2 Reents",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_57",
    "E. Nr. 3 Hümme",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_58",
    "Nr. 9 Halstrup - Westestede",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_59",
    "Nr. 11 Linswege",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_60",
    "E. Nr. 12 Reiners",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_61",
    "Nr. 12 Petersfeld",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_62",
    "E. Nr. 8 Deye",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_63",
    "Nr. 14 Garnholt",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_64",
    "E. Nr. 9 Borgmann",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_65",
    "Nr. 13 Garnholterdamm",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_66",
    "Nr. 7 Mansholt",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_67",
    "Nr. 8 Neuenkruge",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_68",
    "E. Nr. 16 Weinland",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_69",
    "Nr. 10 Heidkamperfeld",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_70",
    "E. Nr. 15 Büsing",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_71",
    "E. Staatsforst Mansholter Büsche",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_72",
    "Nr. 9 Bokel",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_73",
    "Nr. 5 Dingsfelde",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_74",
    "E. Staatsforst Horstbüsche",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_75",
    "Nr. 3 Wiefelstedermoor",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_76",
    "Nr. 4 Wemkendorf",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_77",
    "Nr. 2 Mollberg",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_78",
    "Nr. 1a Hollen",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_79",
    "Nr. 8a Spohle",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_80",
    "Nr. 1 Dringenburg",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_81",
    "E. Nr. 11 Kaeseberg",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_82",
    "Nr. 7a Liethermoor",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_83",
    "Nr. 12 Wahnbek",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_84",
    "E. Nr. 11 Zur Horst",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_85",
    "E. Nr. 1 Hullmann",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_86",
    "E. Nr. 9 Funch",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_87",
    "Nr. 10/11 Ipwege/Ipweger Moor",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_88",
    "E. Nr. 5 Folte",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_89",
    "Nr. 9 Barghorn",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_90",
    "Nr. 8 Südende",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_91",
    "E. Nr. 10 Erbgroßherzog",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_92",
    "Nr. 7 Leuchtenburg - Kleinenfelde",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_93",
    "E. Nr. 3 von Essen",
    "Rastede",
    "9"
  ],
  [
    "JAGDBEZIRKE_94",
    "E. Nr. 8 Daun",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_95",
    "E. Nr. 7 Büsselmann",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_96",
    "Nr. 6 Hankhausen - Kleibrok",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_97",
    "Nr. 5 Delfhausen",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_98",
    "Nr. 4 Lehmden",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_99",
    "E. Nr. 6 Hümme",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_100",
    "E. Nr. 4 Gut Hahn",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_101",
    "E. Nr. 2 Bulling",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_102",
    "Nr. 2 Bekhausen",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_103",
    "Nr. 3 Hahnermoor - Rastederberg",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_104",
    "Nr. 1 Heubült",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_105",
    "E. Nr. 14 Hollwegermoor (NSG)",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_106",
    "Nr. 5 Moorburg",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_107",
    "Nr. 7 Dänikhorst",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_108",
    "Nr. 7 Nordloh",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_109",
    "Nr. 16 Fikensolt - Maxwald",
    "Westerstede",
    "3"
  ],
  [
    "JAGDBEZIRKE_110",
    "Nr. 15 Hüllstede- -Gießelhorst",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_111",
    "E. Staatsforst Wittenheim - Herrenkamp",
    "Westerstede",
    "1"
  ],
  [
    "JAGDBEZIRKE_112",
    "E. Nr. 11 Meyerhausen",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_113",
    "E. Nr. 12 Meyer - Hullmann",
    "Rastede",
    "8"
  ],
  [
    "JAGDBEZIRKE_114",
    "E. Nr. 2 Oltmanns",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_115",
    "Nr. 9a Conneforde",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_116",
    "E. Nr. 16 Ocholter Moor",
    "Edewecht",
    "3/6"
  ],
  [
    "JAGDBEZIRKE_117",
    "E. Nr. 1 Schröder Holtgast",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_118",
    "Nr. 4 Vreschen - Bokel",
    "Apen",
    "4"
  ],
  [
    "JAGDBEZIRKE_119",
    "Nr. 15 Wehnen",
    "Bad Zwischenahn",
    "10"
  ],
  [
    "JAGDBEZIRKE_120",
    "E. Nr. 12 Struß/Dringenburg",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_121",
    "Nr. 6 Ohrwege",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_122",
    "Nr. 5 Rostrup",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_123",
    "Nr. 1 Zwischenahner Meer",
    "Bad Zwischenahn",
    "5"
  ],
  [
    "JAGDBEZIRKE_124",
    "E. Nr. 7 Deetjen",
    "Westerstede",
    "2"
  ],
  [
    "JAGDBEZIRKE_125",
    "E. Nr. 2 Bloh",
    "Bad Zwischenahn",
    "10"
  ],
  [
    "JAGDBEZIRKE_126",
    "Nr. 6 Gristede",
    "Wiefelstede",
    "7"
  ],
  [
    "JAGDBEZIRKE_127",
    "E. Nr. 18 Bruns",
    "Wiefelstede",
    "7"
  ]
];
const RP_IDENTITIES = [
  [
    1,
    "gemeinschaftlicher Teiljagdbezirk Trier-Pfalzel",
    "JB Trier-Pfalzel"
  ],
  [
    2,
    "Teileigenjagdbezirk Pfalzel-Nord",
    "JB Pfalzel-Nord"
  ],
  [
    3,
    "gemeinschaftlicher Teiljagdbezirk Trier IV (Biewer)",
    "JB Trier IV (Biewer)"
  ],
  [
    4,
    "Teileigenjagdbezirk Pfalzel-Süd",
    "JB Pfalzel-Süd"
  ],
  [
    5,
    "gemeinschaftlicher Teiljagdbezirk Zewen",
    "JB Zewen"
  ],
  [
    8,
    "gemeinschaftlicher Teiljagdbezirk Trier-Ehrang",
    "JB Trier-Ehrang"
  ],
  [
    9,
    "gemeinschaftlicher Teiljagdbezirk Kernscheid",
    "JB Kernscheid"
  ],
  [
    10,
    "gemeinschaftlicher Teiljagdbezirk Irsch",
    "JB Irsch"
  ],
  [
    11,
    "gemeinschaftlicher Teiljagdbezirk Trier Ia",
    "JB Trier Ia"
  ],
  [
    12,
    "Eigenjagdbezirk Domäne Avelsbach",
    "EJB Domäne Avelsbach"
  ],
  [
    13,
    "gemeinschaftlicher Teiljagdbezirk Ruwer-Paulin",
    "JB Ruwer-Paulin"
  ],
  [
    14,
    "Eigenjagdbezirk Karthäuser Hof",
    "EJB Karthäuser Hof"
  ],
  [
    15,
    "Staatswald",
    "JB Staatswald"
  ],
  [
    18,
    "Eigenjagdbezirk Staatsforst Altenhof",
    "EJB Staatsforst Altenhof"
  ],
  [
    19,
    "Eigenjagdbezirk VH Sievenicher Hof",
    "EJB VH Sievenicher Hof"
  ],
  [
    24,
    "Eigenjagdbezirk VH Kockelsberg",
    "EJB VH Kockelsberg"
  ],
  [
    25,
    "gemeinschaftlicher Teiljagdbezirk Kürenz",
    "JB Kürenz"
  ],
  [
    26,
    "gemeinschaftlicher Teiljagdbezirk Ruwer-Eitelsbach",
    "EJB Grüneberg"
  ],
  [
    27,
    "Eigenjagdbezirk Grünhaus",
    "EJB Grünhaus"
  ],
  [
    28,
    "gemeinschaftlicher Teiljagdbezirk Tarforst-Filsch",
    "JB Tarforst-Filsch"
  ],
  [
    29,
    "Eigenjagdbezirk Grüneberg",
    "EJB Grünhaus"
  ],
  [
    31,
    "gemeinschaftlicher Teiljagdbezirk Trier III-C",
    "JB Trier III-C"
  ],
  [
    37,
    "gemeinschaftlicher Teiljagdbezirk Trier III-A",
    "JB Trier III-A"
  ],
  [
    38,
    "gemeinschaftlicher Teiljagdbezirk Trier III-B",
    "JB Trier III-B"
  ],
  [
    41,
    "Eigenjagdbezirk Kobenbach",
    "EJB Kobenbach"
  ],
  [
    50,
    "Bund",
    "JB Bund"
  ],
  [
    53,
    "gemeinschaftlicher Teiljagdbezirk Trier Ib",
    "JB Trier Ib"
  ],
  [
    54,
    "Eigenjagdbezirk Mattheiser Wald",
    "EJB Mattheiser Wald"
  ]
];
const RP_ENVELOPE = {
  "serviceTitle": "Ordnungsrecht Trier",
  "collectionId": "4350",
  "collectionName": "ms:jagdbezirke",
  "collectionTitle": "Jagdbezirke Trier",
  "title": "Jagdbezirke Trier",
  "id": "ms:jagdbezirke",
  "description": "Jagdbezirke der Stadt Trier untergliedert in Jagdbezirk (Abkürzung JB) und Eigenjagdbezirk (Abkürzung EJB). (Polygon)",
  "extent": {
    "spatial": {
      "minx": "6.541518",
      "miny": "49.691966",
      "maxx": "6.755924",
      "maxy": "49.861523"
    },
    "temporal": []
  },
  "type": "FeatureCollection",
  "links": [
    {
      "rel": "self",
      "type": "application/geo+json",
      "title": "this document",
      "href": "https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=0"
    },
    {
      "rel": "next",
      "type": "application/geo+json",
      "title": "next page",
      "href": "https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=100"
    },
    {
      "rel": "last",
      "type": "application/geo+json",
      "title": "last page",
      "href": "https://www.geoportal.rlp.de/spatial-objects/630/collections/ms:jagdbezirke/items?f=json&limit=100&offset=0"
    }
  ],
  "numberMatched": 28,
  "numberReturned": 28,
  "timeStamp": "2026-12-02T16:47:15.3600Z",
  "genTime": 0.45880794525146484
};
const STAMP = '2026-12-02T18:00:00.000Z', WFS = 'http://www.opengis.net/wfs/2.0';
const sources = {
  ni: Object.freeze({ id:'de-ni-ammerland-jagdbezirke-20250619',country:'DE',region:'NI',datasetDate:'2025-06-19' }),
  rp: Object.freeze({ id:'de-rp-trier-jagdbezirke-20240716',country:'DE',region:'RP',datasetDate:'2024-07-16' }),
};
const prepared = overrides => createLoader(overrides)('lib/revier-german-boundaries-server.js');
const polygon = () => ({type:'Polygon',coordinates:[[[8,50],[8.01,50],[8.01,50.01],[8,50.01],[8,50]]]});
const multipart = () => ({type:'MultiPolygon',coordinates:[polygon().coordinates,[[[8.02,50],[8.03,50],[8.03,50.01],[8.02,50.01],[8.02,50]]]]});
function collection(key) {
  if (key === 'ni') return {type:'FeatureCollection',features:NI_IDENTITIES.map(([id,name,municipality,hegering])=>({type:'Feature',id,geometry:polygon(),properties:{Gemeinde:municipality,Jagdbezirk:name,Hegering:hegering,Hektar:1,Flaeche_qm:10000}}))};
  return {...structuredClone(RP_ENVELOPE),features:RP_IDENTITIES.map(([id,name,short])=>({type:'Feature',properties:{ID1:id,Jagdbezirk:name,Kurzname:short},bbox:[8,50,8.01,50.01],geometry:polygon(),$schema:null,$context:null}))};
}
const count = key => key === 'ni' ? 128 : 28;
const hits = (key,attrs='',children='') => `<?xml version="1.0" encoding="UTF-8"?><wfs:FeatureCollection xmlns:wfs="${WFS}" numberMatched="${count(key)}" numberReturned="0"${attrs}>${children}</wfs:FeatureCollection>`;
const failure = {code:'REVIER_BOUNDARIES_UNAVAILABLE'};
const fails = fn => assert.throws(fn,failure), rejects = value => assert.rejects(value,failure);
const tick = () => new Promise(resolve=>setImmediate(resolve));
function response(body,mime='application/geo+json',extra={}) {
  const raw=typeof body==='string'||body instanceof Uint8Array||body instanceof ReadableStream?body:JSON.stringify(body);
  const value=new Response(raw,{status:extra.status||200,headers:{'content-type':mime,...extra.headers}});
  for(const key of ['url','redirected'])if(extra[key]!==undefined)Object.defineProperty(value,key,{value:extra[key]});return value;
}
function transport(a,key,options={}) {
  const featuresUrl=key==='ni'?a.AMMERLAND_BOUNDARY_URL:a.TRIER_BOUNDARY_URL,hitsUrl=key==='ni'?a.AMMERLAND_BOUNDARY_HITS_URL:a.TRIER_BOUNDARY_HITS_URL,calls=[];
  return {calls,fetcher:async(url,request)=>{calls.push({url,request});assert.ok([featuresUrl,hitsUrl].includes(url),'Only reviewed source and count endpoints may be fetched');return url===featuresUrl?response(options.raw??collection(key),options.featureMime??(key==='ni'?'application/geo+json;charset=UTF-8':'application/vnd.geo+json'),options.featureExtra):response(options.xml??hits(key),options.hitsMime??'application/gml+xml; version=3.2',options.hitsExtra)}};
}
const args=(key,fetcher)=>({source:sources[key],fetcher,now:()=>Date.parse(STAMP)});
const parse=(a,key,raw=collection(key),confirmation={count:count(key)},source=sources[key],stamp=STAMP)=>a.parseGermanBoundaries(raw,stamp,source,confirmation);

test('Only the two reviewed local source identities and unchanged shared limits are admitted',()=>{
  const a=prepared();assert.equal(a.AMMERLAND_BOUNDARY_SOURCE_ID,sources.ni.id);assert.equal(a.TRIER_BOUNDARY_SOURCE_ID,sources.rp.id);
  assert.deepEqual(a.GERMAN_BOUNDARY_LIMITS,{bytes:8388608,hitsBytes:65536,features:500,positions:250000,operations:12000000,timeoutMs:18000});
  for(const key of ['ni','rp'])for(const patch of [{id:'unknown'},{country:'CH'},{region:key==='ni'?'RP':'NI'},{datasetDate:'2026-12-02'}])fails(()=>parse(a,key,collection(key),{count:count(key)},{...sources[key],...patch}));
  for(const stamp of ['today','2026-02-30T00:00:00.000Z','2024-01-01T00:00:00.000Z','2026-12-02T18:00:00Z'])fails(()=>parse(a,'ni',collection('ni'),{count:128},sources.ni,stamp));
});

test('Full original catalogue identities, all coordinates and separately repeated business numbers survive unchanged',()=>{
  const a=prepared();for(const key of ['ni','rp']){
    const raw=collection(key);raw.features[0].geometry=multipart();const before=structuredClone(raw),result=parse(a,key,raw);
    assert.equal(result.entries.length,count(key));assert.deepEqual(raw,before);assert.deepEqual(result.entries.find(x=>x.id===(key==='ni'?'0':'1')).boundary,multipart());
    assert.deepEqual(result.completeness,{numberMatched:count(key),numberReturned:count(key),featureCount:count(key),complete:true,territories:count(key),protectedAreas:0,ready:count(key),unsupported:0});
    assert.ok(Object.isFrozen(result)&&Object.isFrozen(result.entries)&&Object.isFrozen(result.completeness));assert.ok(result.entries.every(Object.isFrozen));
  }
  const ni=parse(a,'ni');assert.ok(ni.entries.some(x=>x.id==='0'));assert.equal(new Set(ni.entries.map(x=>x.id)).size,128);
  assert.ok(ni.entries.filter(x=>/^Nr\. 1 /.test(x.name)).length>1,'Business district numbers repeat across municipalities and are not identities');
  const rp=parse(a,'rp');assert.equal(rp.entries.find(x=>x.id==='26').name,'gemeinschaftlicher Teiljagdbezirk Ruwer-Eitelsbach');assert.equal(rp.entries.find(x=>x.id==='29').name,'Eigenjagdbezirk Grüneberg');
});

test('NSG original name retains its district role with a separate precise protection-rule notice',()=>{
  const value=parse(prepared(),'ni').entries.find(x=>x.id==='105');assert.equal(value.name,'E. Nr. 14 Hollwegermoor (NSG)');assert.equal(value.kind,'territory');assert.equal(value.status,'ready');assert.ok(value.boundary);assert.match(value.message,/örtlichen Schutzregelungen.*gesondert/);assert.match(value.message,/keine Aussage.*pauschales Jagdverbot/);
});

test('Missing, stale, contradictory or incomplete count evidence rejects the complete catalogue',()=>{
  const a=prepared();for(const key of ['ni','rp']){
    for(const confirmation of [null,{count:String(count(key))},{count:count(key)-1},{count:count(key),next:'page2'},{count:count(key),objectIds:[]}])fails(()=>parse(a,key,collection(key),confirmation));
    const raw=collection(key);raw.features.pop();fails(()=>parse(a,key,raw));raw.features=Array.from({length:501},()=>collection(key).features[0]);fails(()=>parse(a,key,raw));
  }
  for(const patch of [{numberMatched:27},{numberMatched:'28'},{numberReturned:27},{next:'page2'},{crs:{type:'name',properties:{name:'EPSG:2056'}}}])fails(()=>parse(a,'rp',{...collection('rp'),...patch}));
  for(const patch of [{numberMatched:128},{crs:null},{links:[]},{next:null}])fails(()=>parse(a,'ni',{...collection('ni'),...patch}));
});

test('Wrong-layer identities, names, roles, extra contact properties and duplicate source IDs fail closed',()=>{
  const a=prepared();for(const key of ['ni','rp']){
    const mutations=[raw=>{raw.features[0].properties.Jagdbezirk='befriedeter Bezirk';},raw=>{raw.features[0].properties.Jagdbezirk='neuer Jagdbezirk';},raw=>{raw.features[0].properties.email='private@example.invalid';},raw=>{raw.features[0].properties.Jagdbezirk+='\u0000';},raw=>{raw.features[0].properties.Jagdbezirk=' '+raw.features[0].properties.Jagdbezirk;},raw=>{raw.features[1]=structuredClone(raw.features[0]);},raw=>{raw.features[0].newLayer='other';}];
    for(const mutate of mutations){const raw=collection(key);mutate(raw);fails(()=>parse(a,key,raw));}
  }
  for(const id of ['../0','JAGDBEZIRKE_00','JAGDBEZIRKE_128','OTHER_0',0]){const raw=collection('ni');raw.features[0].id=id;fails(()=>parse(a,'ni',raw));}
  for(const patch of [{Gemeinde:'Andere Gemeinde'},{Hegering:'../1'},{Hektar:'1'},{Hektar:0},{Flaeche_qm:Infinity}]){const raw=collection('ni');Object.assign(raw.features[0].properties,patch);fails(()=>parse(a,'ni',raw));}
  for(const patch of [{ID1:'1'},{ID1:55},{ID1:0},{Kurzname:'künftiges Revier'}]){const raw=collection('rp');Object.assign(raw.features[0].properties,patch);fails(()=>parse(a,'rp',raw));}
});

test('The precisely observed Trier next links are inert and cannot be replaced or followed',async()=>{
  const a=prepared(),io=transport(a,'rp',{xml:hits('rp',' next="https://geoportal.trier.de/trier/mod_ogc/wfs_getmap.php?mapfile=ordnungsrecht&amp;mapfile=ordnungsrecht&amp;SERVICE=WFS&amp;VERSION=2.0.0&amp;REQUEST=GetFeature&amp;TYPENAMES=ms%3Ajagdbezirke"')});
  const result=await a.fetchGermanBoundaries(args('rp',io.fetcher));assert.equal(result.entries.length,28);assert.equal(io.calls.length,2);
  for(const change of [raw=>raw.links[1].href='https://example.invalid/next',raw=>raw.links[1].href=raw.links[1].href.replace('100','200'),raw=>raw.links.pop(),raw=>raw.links.reverse(),raw=>raw.collectionId='4351',raw=>raw.features[0].$schema='https://example.invalid/schema']){const raw=collection('rp');change(raw);fails(()=>parse(a,'rp',raw));}
});

test('Unsupported original topology remains explicit and is never repaired or partially returned',()=>{
  const a=prepared();for(const geometry of [{type:'Point',coordinates:[8,50]},{type:'Polygon',coordinates:[[[8,50],[8.01,50.01],[8,50.01],[8.01,50],[8,50]]]},null])for(const key of ['ni','rp']){
    const raw=collection(key);raw.features[0].geometry=geometry;const before=structuredClone(raw),value=parse(a,key,raw),entry=value.entries.find(x=>x.id===(key==='ni'?'0':'1'));assert.equal(entry.boundary,null);assert.equal(entry.status,'unsupported');assert.equal(value.completeness.unsupported,1);assert.match(entry.message,/nicht vereinfacht/);assert.deepEqual(raw,before);
  }
});

test('Whole-payload point limits count unsupported geometry before its topology check',()=>{
  const raw=collection('ni');raw.features[0].geometry={type:'LineString',coordinates:Array.from({length:250001},()=>[8,50])};fails(()=>parse(prepared(),'ni',raw));
  let budget=0,calls=0;const a=prepared({'./revier-geometry':{createRevierGeometryBudget:n=>{budget=n;return{}},validateRevierGeometry:()=>{calls++;throw Error('unsupported')}}});const parsed=parse(a,'rp');assert.equal(budget,12000000);assert.equal(calls,28);assert.equal(parsed.completeness.unsupported,28);
});

test('Transport uses only fixed public feature/count URLs, no personal headers, and independent fixed full counts',async()=>{
  for(const key of ['ni','rp']){const a=prepared(),io=transport(a,key),result=await a.fetchGermanBoundaries(args(key,io.fetcher));assert.equal(result.fetchedAt,STAMP);assert.equal(result.entries.length,count(key));assert.equal(io.calls.length,2);
    for(const {url,request}of io.calls){assert.equal(request.redirect,'error');assert.ok(request.signal instanceof AbortSignal);assert.equal(request.headers['Accept-Encoding'],'identity');assert.equal(Object.hasOwn(request.headers,'Authorization'),false);assert.equal(Object.hasOwn(request.headers,'Cookie'),false);assert.doesNotMatch(url,/account|private|bbox|simplif|position|person|adresse|email/i);}
  }
  let called=0;await rejects(prepared().fetchGermanBoundaries({source:{...sources.ni,id:'unknown'},fetcher(){called++}}));assert.equal(called,0);
});

test('MIME and UTF-8 are checked for both streams without broad HTML or charset exceptions',async()=>{
  for(const key of ['ni','rp']){
    for(const featureMime of ['application/json','application/geo+json; charset=UTF-8']){const a=prepared(),io=transport(a,key,{featureMime});assert.equal((await a.fetchGermanBoundaries(args(key,io.fetcher))).entries.length,count(key));}
    for(const featureMime of ['text/html; charset=utf-8','text/plain','application/json; charset=iso-8859-1','application/json; charset="utf-8','application/json; charset=utf-8"','application/json; charset=utf-8; charset=utf-8','application/json; unknown=1']){const a=prepared(),io=transport(a,key,{featureMime});await rejects(a.fetchGermanBoundaries(args(key,io.fetcher)));}
    for(const hitsMime of ['application/json','text/html','text/xml; charset=latin1']){const a=prepared(),io=transport(a,key,{hitsMime});await rejects(a.fetchGermanBoundaries(args(key,io.fetcher)));}
    for(const options of [{raw:new Uint8Array([123,255,125])},{xml:new Uint8Array([60,255,62])}]){const a=prepared(),io=transport(a,key,options);await rejects(a.fetchGermanBoundaries(args(key,io.fetcher)));}
  }
  const a=prepared(),io=transport(a,'ni',{featureMime:'application/vnd.geo+json'});await rejects(a.fetchGermanBoundaries(args('ni',io.fetcher)));
});

test('Redirects, altered final URLs, status failures and compressed responses reject and clean up',async()=>{
  for(const key of ['ni','rp'])for(const options of [{featureExtra:{redirected:true}},{featureExtra:{url:'https://example.invalid/elsewhere'}},{hitsExtra:{url:'https://example.invalid/hits'}},{featureExtra:{status:302}},{hitsExtra:{status:503}},{featureExtra:{headers:{'content-encoding':'gzip'}}},{hitsExtra:{headers:{'content-encoding':'br'}}}]){const a=prepared(),io=transport(a,key,options);await rejects(a.fetchGermanBoundaries(args(key,io.fetcher)));assert.ok(io.calls.every(x=>x.request.signal.aborted));}
});

test('Hits XML refuses entities, namespace confusion, children, next pages and any revised count',async()=>{
  for(const key of ['ni','rp']){
    const valid=hits(key),bad=[valid.replace(WFS,'https://example.invalid/wfs'),valid.replace('numberReturned="0"','numberReturned="1"'),valid.replace('numberMatched="'+count(key)+'"','numberMatched="'+(count(key)+1)+'"'),valid.replace('numberMatched="'+count(key)+'"','numberMatched="&#49;"'),hits(key,'','<wfs:member/>'),hits(key,'','not empty'),hits(key,' next="https://example.invalid/next"'),hits(key,' xmlns:gml="https://example.invalid/notgml"'),valid+valid,'<!DOCTYPE x SYSTEM "https://example.invalid/external.dtd">'+valid,'<!DOCTYPE x [<!ENTITY count "128">]>'+valid,'<?other process?>'+valid,valid.replace('</wfs:FeatureCollection>','')];
    for(const xml of bad){const a=prepared(),io=transport(a,key,{xml});await rejects(a.fetchGermanBoundaries(args(key,io.fetcher)));assert.equal(io.calls.length,2);}
    const a=prepared(),xml=valid.replaceAll('wfs:','other:').replace('xmlns:wfs=','xmlns:other='),io=transport(a,key,{xml});assert.equal((await a.fetchGermanBoundaries(args(key,io.fetcher))).entries.length,count(key));
  }
});

test('Declared lengths, actual bytes and shared eight-MiB budget are enforced without clipping',async()=>{
  for(const options of [{featureExtra:{headers:{'content-length':'-1'}}},{hitsExtra:{headers:{'content-length':'9007199254740992'}}},{featureExtra:{headers:{'content-length':'0'}}},{raw:new Uint8Array(8388609)},{xml:' '.repeat(65537)}]){const a=prepared(),io=transport(a,'ni',options);await rejects(a.fetchGermanBoundaries(args('ni',io.fetcher)));}
  const a=prepared(),body=JSON.stringify(collection('ni')),padded=body+' '.repeat(a.GERMAN_BOUNDARY_LIMITS.bytes-Buffer.byteLength(body)-16),io=transport(a,'ni',{raw:padded});await rejects(a.fetchGermanBoundaries(args('ni',io.fetcher)));
});

test('An oversized declared body is cancelled before reading; absent stream and non-byte chunks fail',async()=>{
  for(const kind of ['large','absent','chunk']){const a=prepared();let cancelled=0,read=0;const io=transport(a,'rp');const fetcher=async(url,options)=>{
    if(url!==a.TRIER_BOUNDARY_URL)return io.fetcher(url,options);
    if(kind==='chunk')return{status:200,redirected:false,url,headers:new Headers({'content-type':'application/geo+json'}),body:{getReader(){return{read:async()=>({done:false,value:'not bytes'}),cancel:async()=>{cancelled++},releaseLock(){}}}}};
    return{status:200,redirected:false,url,headers:new Headers({'content-type':'application/geo+json',...(kind==='large'?{'content-length':'8388609'}:{})}),body:kind==='absent'?null:{cancel:async()=>{cancelled++},getReader(){read++;throw Error('must not read')}}};
  };await rejects(a.fetchGermanBoundaries(args('rp',fetcher)));if(kind==='large'){assert.equal(read,0);assert.equal(cancelled,1);}if(kind==='chunk')assert.ok(cancelled>=1);}
});

test('Deadline aborts ignored requests and a late response body is cancelled without returning data',async()=>{
  const a=prepared(),originalSet=global.setTimeout,originalClear=global.clearTimeout,calls=[],waiters=[];let fire,cancelled=0;
  global.setTimeout=(fn,ms,...args)=>{if(ms===18000){fire=fn;return{deadline:true}}return originalSet(fn,ms,...args)};global.clearTimeout=id=>{if(!id?.deadline)originalClear(id)};
  try{const job=a.fetchGermanBoundaries(args('ni',(url,request)=>{calls.push(request);return new Promise(resolve=>waiters.push({url,resolve}))})),rejected=rejects(job);await tick();assert.equal(calls.length,2);fire();await rejected;assert.ok(calls.every(x=>x.signal.aborted));}
  finally{global.setTimeout=originalSet;global.clearTimeout=originalClear;}
  for(const value of waiters)value.resolve({status:200,redirected:false,url:value.url,headers:new Headers({'content-type':'application/json'}),body:{cancel:async()=>{cancelled++},getReader(){throw Error('late body must not be read')}}});await tick();assert.equal(cancelled,2);
});

test('Deadline cancels an in-flight reader and both readers release locks after rejection',async()=>{
  const a=prepared(),originalSet=global.setTimeout,originalClear=global.clearTimeout,signals=[];let fire,cancelled=0,released=0,pendingRead;
  global.setTimeout=(fn,ms,...args)=>{if(ms===18000){fire=fn;return{deadline:true}}return originalSet(fn,ms,...args)};global.clearTimeout=id=>{if(!id?.deadline)originalClear(id)};
  try{const fetcher=async(url,request)=>{signals.push(request.signal);return{status:200,redirected:false,url,headers:new Headers({'content-type':url===a.AMMERLAND_BOUNDARY_URL?'application/geo+json':'application/xml'}),body:{getReader(){return{read:()=>new Promise(resolve=>{pendingRead=resolve}),cancel:async()=>{cancelled++},releaseLock(){released++}}}}}};const job=a.fetchGermanBoundaries(args('ni',fetcher)),rejected=rejects(job);await tick();fire();await rejected;assert.ok(signals.every(x=>x.aborted));assert.ok(cancelled>=2);assert.equal(released,2);pendingRead?.({done:true});await tick();}
  finally{global.setTimeout=originalSet;global.clearTimeout=originalClear;}
});
