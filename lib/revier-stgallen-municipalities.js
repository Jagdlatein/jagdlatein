// © Kanton St.Gallen · ANJF / AREG, CC BY 4.0. Original JR_REVIER_F
// GEMEINDE grouped by R_NR for the 144 Jagdgebiete only. Archive 2024-08-19.
// https://metadata.geo.sg.ch/geo_records/33 · https://creativecommons.org/licenses/by/4.0/
import { getStGallenBoundaryKind } from './revier-stgallen-catalogue';

export const SG_ARCHIVE = 'ch-sg-jagdreviere-20240819';
const groups = {
  "St. Gallen": [1, 2, 3],
  "Wittenbach": [4],
  "Häggenschwil": [5],
  "Muolen": [6],
  "Mörschwil, Tübach, Steinach": [7],
  "Berg, Steinach": [9],
  "Eggersriet": [11],
  "Rorschacherberg": [12],
  "Thal, Rheineck": [13],
  "St. Margrethen": [15],
  "Au": [16],
  "Berneck": [17],
  "Balgach": [18],
  "Diepoldsau": [19],
  "Widnau": [20],
  "Rebstein": [21],
  "Marbach": [22],
  "Altstätten": [23, 24, 25, 26],
  "Eichberg": [27],
  "Oberriet": [28, 29, 30],
  "Rüthi": [31],
  "Sennwald": [32, 33],
  "Gams": [34],
  "Grabs": [35, 153],
  "Buchs": [38],
  "Sevelen": [39, 40],
  "Wartau": [41, 42, 43],
  "Sargans": [44],
  "Vilters-Wangs": [45, 46, 47],
  "Bad Ragaz": [48],
  "Pfäfers": [50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60],
  "Mels": [61, 62, 63, 64, 65, 66, 67, 68],
  "Flums": [69, 70, 71, 72, 73],
  "Walenstadt": [74, 75],
  "Quarten": [76, 77, 78, 79, 80],
  "Amden": [81, 82, 83],
  "Weesen": [84],
  "Schänis": [85, 86, 87],
  "Benken": [88],
  "Kaltbrunn": [89],
  "Gommiswald": [90, 91, 92],
  "Uznach": [93],
  "Schmerikon": [94],
  "Rapperswil-Jona": [95],
  "Eschenbach": [96, 97, 98],
  "Wildhaus-Alt St.Johann": [99, 100, 101, 102],
  "Nesslau": [103, 104, 105, 106, 107, 108, 109],
  "Ebnat-Kappel": [110, 111, 112],
  "Wattwil": [114, 120, 150, 151],
  "Lichtensteig": [115],
  "Neckertal": [116, 117, 118, 119, 129, 130, 131],
  "Lütisburg": [122],
  "Mosnang": [123, 124, 125],
  "Kirchberg": [126, 127, 128],
  "Jonschwil": [133],
  "Oberuzwil": [134],
  "Uzwil": [135],
  "Flawil": [136],
  "Degersheim": [137],
  "Wil": [138],
  "Wil, Zuzwil": [139],
  "Oberbüren": [140],
  "Niederbüren": [141],
  "Niederhelfenschwil": [142],
  "Gossau": [143],
  "Andwil": [145],
  "Waldkirch": [146, 147, 148],
  "Gaiserwald": [149],
  "Untereggen, Goldach": [152],
  "Bütschwil-Ganterschwil": [154],
};
const byId = new Map(Object.entries(groups).flatMap(([name, keys]) => {
  const municipalities = Object.freeze(name.split(', '));
  return keys.map(key => [String(key), municipalities]);
}));

export function stGallenMunicipalities(sourceId, entry) {
  if (sourceId !== SG_ARCHIVE || entry?.kind !== 'territory' || getStGallenBoundaryKind(entry.id, entry.name) !== 'territory') return null;
  return byId.get(entry.id) || null;
}
