import { ZURICH, zurichSelectable } from './revier-zurich-catalogue';
import { XMLParser, XMLValidator } from "fast-xml-parser";
import { normalizeExamProfile } from "./exam-profile";
import { normalizeRevierPlan } from "./revier-planning";
import { validateRevierGeometry, revierGeometryInfo, createRevierGeometryBudget, REVIER_GEOMETRY_LIMITS } from "./revier-geometry";
import { normalizeRevierBoundarySource, getRevierBoundaryNotices, getRevierBoundaryDateLabel } from "./revier-provenance";
import { normalizeInspection } from "./revier-inspection";
import { REVIER_FACILITY_TYPES } from "./revier-entry-types";

// User-supplied geometry only. A polygon does not establish official boundaries,
// jurisdiction, access rights or the applicability of a legal notice.
const MAX_TEXT_BYTES = 256 * 1024;
const MAX_FULL_KML_BYTES = 1024 * 1024;
const MAX_TERRITORIES = 10;
const MAX_FACILITIES = 50;
const MAX_OBSERVATIONS = 100;

export const EMPTY_REVIER_SETTINGS = Object.freeze({
  version: 1,
  territories: Object.freeze([]),
  activeId: null,
  channels: Object.freeze({ email: false, push: false }),
});

function record(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function exactKeys(value, keys) {
  return record(value) && Object.keys(value).length === keys.length &&
    keys.every(key => Object.hasOwn(value, key));
}

function validName(value) {
  return typeof value === "string" && value.trim().length > 0 && value.trim().length <= 80 &&
    !/[\u0000-\u001f\u007f]/.test(value);
}

function validId(value) { return typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value); }

function validNote(value) { return typeof value === "string" && value.length <= 280 && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value); }

function validatedPosition(value) {
  if (!Array.isArray(value) || value.length !== 2 || !value.every(number => typeof number === "number" && Number.isFinite(number)) ||
    Math.abs(value[0]) > 180 || Math.abs(value[1]) > 90) fail("Der Eintrag enthält ungültige Ortskoordinaten.");
  return Object.freeze([...value]);
}

function normalizedDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;
  const canonical = parsed.toISOString();
  return canonical.slice(0, 19) === value.slice(0, 19) ? canonical : null;
}

function validatedFacilities(value) {
  if (!Array.isArray(value) || value.length > MAX_FACILITIES) fail("Pro Gebiet sind höchstens 50 Einrichtungen möglich.");
  const ids = new Set();
  return Object.freeze(Array.from(value, facility => {
    const extended = record(facility) && Object.hasOwn(facility, "inspection");
    const inspection = extended ? normalizeInspection(facility.inspection, facility.type) : null;
    if ((extended && !inspection) || !exactKeys(facility, ["id", "name", "type", "position", "note", ...(extended ? ["inspection"] : [])]) || !validId(facility.id) || ids.has(facility.id) ||
      !validName(facility.name) || !REVIER_FACILITY_TYPES.some(item => item.id === facility.type) || !validNote(facility.note)) fail("Eine Einrichtung ist unvollständig oder ungültig.");
    ids.add(facility.id);
    return Object.freeze({ id: facility.id, name: facility.name.trim(), type: facility.type, position: validatedPosition(facility.position), note: facility.note, ...(inspection ? { inspection } : {}) });
  }));
}

function validatedObservations(value) {
  if (!Array.isArray(value) || value.length > MAX_OBSERVATIONS) fail("Pro Gebiet sind höchstens 100 Sichtungen möglich.");
  const ids = new Set();
  return Object.freeze(Array.from(value, observation => {
    if (!exactKeys(observation, ["id", "species", "count", "observedAt", "position", "note"]) || !validId(observation.id) || ids.has(observation.id) ||
      !validName(observation.species) || !Number.isInteger(observation.count) || observation.count < 1 || observation.count > 10000 || !validNote(observation.note)) fail("Eine Sichtung ist unvollständig oder ungültig.");
    const observedAt = normalizedDate(observation.observedAt);
    if (!observedAt) fail("Eine Sichtung enthält kein gültiges UTC-Datum.");
    ids.add(observation.id);
    return Object.freeze({ id: observation.id, species: observation.species.trim(), count: observation.count, observedAt,
      position: validatedPosition(observation.position), note: observation.note });
  }));
}

function fail(message) { throw new Error(message); }

function validatedBoundary(value, budget) { return validateRevierGeometry(value, budget); }

export function normalizeRevierSettings(value) {
  try {
    if (!exactKeys(value, ["version", "territories", "activeId", "channels"]) || value.version !== 1 ||
      !Array.isArray(value.territories) || value.territories.length > MAX_TERRITORIES ||
      !exactKeys(value.channels, ["email", "push"]) || typeof value.channels.email !== "boolean" || typeof value.channels.push !== "boolean") return null;
    const ids = new Set();
    const territories = [];
    const geometryBudget = createRevierGeometryBudget(REVIER_GEOMETRY_LIMITS.settingsOperations);
    for (const territory of value.territories) {
      if (!record(territory) || !["id", "name", "country", "region", "boundary"].every(key => Object.hasOwn(territory, key)) ||
        Object.keys(territory).some(key => !["id", "name", "country", "region", "boundary", "facilities", "observations", "plans", "boundarySource"].includes(key)) ||
        !validId(territory.id) || ids.has(territory.id) || !validName(territory.name)) return null;
      const profile = normalizeExamProfile(territory);
      if (!profile) return null;
      const boundarySource = Object.hasOwn(territory, "boundarySource") ? normalizeRevierBoundarySource(territory.boundarySource, profile) : null;
      if (Object.hasOwn(territory, "boundarySource") && (!boundarySource || territory.boundary === null)) return null;
      const planValues = Object.hasOwn(territory, "plans") ? territory.plans : [];
      if (!Array.isArray(planValues) || planValues.length > 10) return null;
      const planIds = new Set();
      const plans = Array.from(planValues, plan => {
        const normalized = normalizeRevierPlan(plan, territory.id);
        if (planIds.has(normalized.id)) throw new Error("Doppelter Termin");
        planIds.add(normalized.id); return normalized;
      });
      ids.add(territory.id);
      territories.push(Object.freeze({ id: territory.id, name: territory.name.trim(), ...profile,
        boundary: territory.boundary === null ? null : validatedBoundary(territory.boundary, geometryBudget),
        facilities: validatedFacilities(Object.hasOwn(territory, "facilities") ? territory.facilities : []),
        observations: validatedObservations(Object.hasOwn(territory, "observations") ? territory.observations : []),
        ...(plans.length ? { plans: Object.freeze(plans) } : {}), ...(boundarySource ? { boundarySource } : {}) }));
    }
    if (value.activeId !== null && (typeof value.activeId !== "string" || !ids.has(value.activeId))) return null;
    const normalized = Object.freeze({ version: 1, territories: Object.freeze(territories), activeId: value.activeId,
      channels: Object.freeze({ email: value.channels.email, push: value.channels.push }) });
    if (new TextEncoder().encode(JSON.stringify(normalized)).length > 2 * 1024 * 1024) return null;
    return normalized;
  } catch { return null; }
}

const KML_CHILDREN = Object.freeze({
  kml: ["Document", "Folder", "Placemark"],
  Document: ["name", "description", "visibility", "Style", "StyleMap", "Folder", "Placemark", "ExtendedData"],
  Folder: ["name", "description", "visibility", "Folder", "Placemark"],
  Placemark: ["name", "description", "visibility", "styleUrl", "Style", "Polygon", "MultiGeometry", "Point", "ExtendedData"],
  MultiGeometry: ["Polygon"],
  Polygon: ["extrude", "tessellate", "altitudeMode", "outerBoundaryIs", "innerBoundaryIs"],
  outerBoundaryIs: ["LinearRing"], innerBoundaryIs: ["LinearRing"],
  LinearRing: ["coordinates", "tessellate", "altitudeMode"],
  Style: ["LineStyle", "PolyStyle"], LineStyle: ["color", "colorMode", "width"],
  PolyStyle: ["color", "colorMode", "fill", "outline"], StyleMap: ["Pair"], Pair: ["key", "styleUrl", "Style"],
  Point: ["coordinates", "altitudeMode", "extrude"], ExtendedData: ["Data"], Data: ["value"], value: [],
  name: [], description: [], visibility: [], styleUrl: [], extrude: [], tessellate: [], altitudeMode: [],
  coordinates: [], color: [], colorMode: [], width: [], fill: [], outline: [], key: [],
});

function parsedKml(text) {
  // No DTD, custom entities, CDATA, processing instructions, network links or
  // executable extensions. XML is parsed as data and never inserted into HTML.
  const instructions = [...text.matchAll(/<\?/g)];
  if (/<!|&(?!(?:amp|lt|gt|quot|apos);)/.test(text) || instructions.length > 1 ||
    (instructions.length === 1 && (instructions[0].index !== 0 || !/^<\?xml\s/.test(text)))) fail("Diese KML-Datei enthält nicht unterstützte XML-Anweisungen oder Entitäten.");
  if (/<\s*\/?\s*(?:NetworkLink|href|script)\b/i.test(text)) fail("Netzwerkverweise und aktive Inhalte werden nicht unterstützt.");
  let depth = 0, tags = 0;
  for (const match of text.matchAll(/<\/?([A-Za-z_][\w.:-]*)\b[^>]*>/g)) {
    if (++tags > 20000) fail("Die KML-Datei ist zu komplex.");
    if (match[0].startsWith("</")) depth--;
    else if (!match[0].endsWith("/>")) depth++;
    if (depth > 24 || depth < 0) fail("Die KML-Datei ist zu tief verschachtelt oder ungültig.");
  }
  if (XMLValidator.validate(text, { allowBooleanAttributes: false }) !== true) fail("Die KML-Datei ist kein gültiges XML.");
  const parser = new XMLParser({ preserveOrder: true, ignoreAttributes: false, parseTagValue: false,
    processEntities: false, ignoreDeclaration: true, trimValues: false });
  let tree;
  try { tree = parser.parse(text); } catch { fail("Die KML-Datei konnte nicht gelesen werden."); }
  const polygons = [], coordinateNodes = [], points = [], placemarks = [];
  function visit(nodes, parent, level = 0) {
    if (!Array.isArray(nodes) || level > 24) fail("Die KML-Struktur wird nicht unterstützt.");
    for (const node of nodes) {
      const keys = Object.keys(node).filter(key => key !== ":@");
      if (keys.length !== 1) fail("Die KML-Struktur ist ungültig.");
      const tag = keys[0];
      if (tag === "#text") {
        if (!parent || (KML_CHILDREN[parent].length > 0 && String(node[tag]).trim())) fail("Unerwarteter Text in der KML-Struktur.");
        continue;
      }
      if (!Object.hasOwn(KML_CHILDREN, tag) || (parent ? !KML_CHILDREN[parent].includes(tag) : tag !== "kml")) fail("Die KML-Datei enthält nicht unterstützte Elemente.");
      for (const [key, value] of Object.entries(node[":@"] || {})) {
        if (key === "@_id" && /^[A-Za-z_][\w.-]{0,99}$/.test(value)) continue;
        if (tag === "Data" && key === "@_name" && /^[A-Za-z][A-Za-z0-9]{0,39}$/.test(value)) continue;
        const namespaces = { "@_xmlns": "http://www.opengis.net/kml/2.2", "@_xmlns:gx": "http://www.google.com/kml/ext/2.2", "@_xmlns:kml": "http://www.opengis.net/kml/2.2", "@_xmlns:atom": "http://www.w3.org/2005/Atom" };
        if (tag === "kml" && namespaces[key] === value) continue;
        fail("Die KML-Datei enthält nicht unterstützte Attribute.");
      }
      if (tag === "styleUrl" && !/^#[A-Za-z_][\w.-]{0,99}$/.test(node[tag].map(item => item["#text"] || "").join("").trim())) fail("Externe Stilreferenzen werden nicht unterstützt.");
      if (tag === "visibility" && !/^[01]$/.test(node[tag].map(item => item["#text"] || "").join("").trim())) fail("Die Sichtbarkeit muss als 0 oder 1 angegeben sein.");
      if (tag === "Polygon") polygons.push(node[tag]);
      if (tag === "Point") points.push(node[tag]);
      if (tag === "Placemark") placemarks.push(node[tag]);
      if (tag === "coordinates" && parent === "LinearRing") coordinateNodes.push(node[tag]);
      visit(node[tag], tag, level + 1);
    }
  }
  if (tree.length !== 1 || !Object.hasOwn(tree[0], "kml")) fail("Die Datei muss genau ein KML-Dokument enthalten.");
  visit(tree, null);
  return { tree, polygons, coordinateNodes, points, placemarks };
}

function coordinatePositions(nodes, maximum = REVIER_GEOMETRY_LIMITS.positions) {
  const coordinateText = nodes.map(node => node["#text"] || "").join("").trim();
  const numberPattern = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const positions = [];
  for (const match of coordinateText.matchAll(/\S+/g)) {
    if (positions.length >= maximum) fail("Die KML-Datei enthält zu viele Eckpunkte oder Punktkoordinaten.");
    const tuple = match[0];
    const parts = tuple.split(",");
    if ((parts.length !== 2 && parts.length !== 3) || !parts.every(part => numberPattern.test(part))) fail("Die KML-Datei enthält ungültige Koordinaten.");
    positions.push(parts.map(Number));
  }
  if (!positions.length) fail("Die KML-Datei enthält keine Koordinaten.");
  return positions;
}

function boundaryFromKml(parsed, reversal = null) {
  const marks = parsed.placemarks.filter(mark => children(mark, "Polygon").length || children(mark, "MultiGeometry").length);
  if (marks.length !== 1) fail("Bitte genau eine Gebietsfläche in einem KML-Eintrag auswählen.");
  const single = children(marks[0], "Polygon"), multi = children(marks[0], "MultiGeometry");
  let polygons, type;
  if (single.length === 1 && multi.length === 0) { polygons = single; type = "Polygon"; }
  else if (single.length === 0 && multi.length === 1) { polygons = children(multi[0], "Polygon"); type = "MultiPolygon"; }
  else fail("Der KML-Eintrag enthält keine eindeutige Polygon- oder MultiPolygonfläche.");
  if (!polygons.length || polygons.length !== parsed.polygons.length || polygons.length > REVIER_GEOMETRY_LIMITS.polygons) fail("Die KML-Datei enthält nicht unterstützte oder mehrfache Gebietsflächen.");
  let ringCount = 0, positionCount = 0;
  const coordinates = polygons.map(polygon => {
    const outer = children(polygon, "outerBoundaryIs"), inner = children(polygon, "innerBoundaryIs");
    if (outer.length !== 1) fail("Eine KML-Teilfläche braucht genau einen Aussenring.");
    return [...outer, ...inner].map(boundary => {
      if (++ringCount > REVIER_GEOMETRY_LIMITS.rings) fail("Die KML-Datei enthält mehr als 64 Ringe.");
      const rings = children(boundary, "LinearRing");
      if (rings.length !== 1) fail("Die KML-Datei enthält keinen eindeutigen Grenzring.");
      const nodes = children(rings[0], "coordinates");
      if (nodes.length !== 1) fail("Ein Grenzring enthält keine eindeutigen Koordinaten.");
      const points = coordinatePositions(nodes[0], REVIER_GEOMETRY_LIMITS.positions - positionCount); positionCount += points.length; return points;
    });
  });
  if (ringCount !== parsed.coordinateNodes.length) fail("Die KML-Datei enthält nicht zugeordnete Ringkoordinaten.");
  if (reversal !== null) {
    if (!/^[01]{1,64}$/.test(reversal) || reversal.length !== ringCount) fail("Die gespeicherte KML-Ringreihenfolge ist ungültig.");
    let index = 0; for (const polygon of coordinates) for (const ring of polygon) if (reversal[index++] === "1") ring.reverse();
  }
  return validatedBoundary({ type, coordinates: type === "Polygon" ? coordinates[0] : coordinates });
}

function checkedText(text, maxBytes = MAX_TEXT_BYTES) {
  if (typeof text !== "string" || !text.trim()) fail("Bitte eine nicht leere KML- oder GeoJSON-Datei auswählen.");
  if (text.length > maxBytes || new TextEncoder().encode(text).length > maxBytes) fail(`Die Datei ist zu gross (höchstens ${maxBytes === MAX_FULL_KML_BYTES ? "1 MiB" : "256 KiB"}).`);
  return text.replace(/^\uFEFF/, "").trim();
}

export function importRevierBoundary(text, format) {
  const source = checkedText(text);
  const kind = typeof format === "string" ? format.toLowerCase().replace(/^\./, "") : "";
  if (kind === "kml") {
    const parsed = parsedKml(source);
    if (parsed.points.length) fail("Diese KML-Datei enthält auch Punkteinträge. Bitte den vollständigen Jagdlatein-KML-Import verwenden.");
    const metadata = kmlMetadata(parsed);
    if (metadata.boundarySource) fail("Diese KML-Datei enthält Quellen- und Lizenzangaben. Bitte den vollständigen Jagdlatein-KML-Import verwenden, damit diese erhalten bleiben.");
    return boundaryFromKml(parsed, metadata.reversal);
  }
  if (kind !== "geojson" && kind !== "json") fail("Unterstützt werden KML und GeoJSON; KMZ bitte vorher entpacken.");
  let value;
  try { value = JSON.parse(source); } catch { fail("Die GeoJSON-Datei ist kein gültiges JSON."); }
  if (record(value) && value.type === "FeatureCollection") {
    if (!Array.isArray(value.features) || value.features.length !== 1) fail("Bitte genau eine GeoJSON-Fläche auswählen.");
    value = value.features[0];
  }
  if (record(value) && value.type === "Feature") {
    if (record(value.properties) && Object.hasOwn(value.properties, "boundarySource")) fail("Quellenangaben dürfen beim reinen Grenzimport nicht verloren gehen. Bitte einen vollständigen Jagdlatein-KML-Export verwenden.");
    value = value.geometry;
  }
  return validatedBoundary(value);
}

function children(nodes, tag) { return nodes.filter(node => Object.hasOwn(node, tag)).map(node => node[tag]); }

function xmlText(nodes) {
  return nodes.map(node => node["#text"] || "").join("").replace(/&(amp|lt|gt|quot|apos);/g, (_, entity) =>
    ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }[entity]));
}

function extendedData(nodes) {
  const extended = children(nodes, "ExtendedData");
  if (extended.length > 1) fail("Mehrfache KML-Datenblöcke werden nicht unterstützt.");
  const data = {};
  for (const node of extended[0] || []) {
    if (Object.hasOwn(node, "#text")) continue;
    const name = node[":@"]?.["@_name"];
    if (!name || Object.hasOwn(data, name) || ["__proto__", "constructor", "prototype"].includes(name)) fail("Die KML-Datenfelder sind ungültig oder mehrfach vorhanden.");
    const values = children(node.Data, "value");
    if (values.length !== 1) fail("Ein KML-Datenfeld hat keinen eindeutigen Wert.");
    Object.defineProperty(data, name, { value: xmlText(values[0]), enumerable: true });
  }
  return data;
}

function kmlMetadata(parsed) {
  const roots = children(parsed.tree[0].kml, "Document");
  if (roots.length > 1) fail("Bitte genau ein KML-Dokument auswählen.");
  const metadata = roots.length === 1 ? extendedData(roots[0]) : {};
  const allowed = ["jagdlateinSchema", "jagdlateinBoundarySource", "jagdlateinRingReversal"];
  const typed = metadata.jagdlateinSchema === "1" && Object.keys(metadata).every(key => allowed.includes(key));
  if (Object.keys(metadata).length && !typed) fail("Die KML-Datei enthält unbekannte Metadaten. Diese werden nicht stillschweigend entfernt.");
  let boundarySource = null;
  if (Object.hasOwn(metadata, "jagdlateinBoundarySource")) {
    const text = metadata.jagdlateinBoundarySource; if (text.length > 2048) fail("Die KML-Quellenangaben sind zu lang.");
    try { boundarySource = normalizeRevierBoundarySource(JSON.parse(text)); } catch {}
    if (!boundarySource || (boundarySource.sourceId === ZURICH && !zurichSelectable(boundarySource.featureId))) fail("Die KML-Quellenangaben sind ungültig oder nicht bekannt.");
  }
  const reversal = Object.hasOwn(metadata, "jagdlateinRingReversal") ? metadata.jagdlateinRingReversal : null;
  if (reversal !== null && !/^[01]{1,64}$/.test(reversal)) fail("Die gespeicherte KML-Ringreihenfolge ist ungültig.");
  return { typed, boundarySource, reversal };
}

// Full import is intentionally limited to our documented, typed KML export.
// Foreign Point metadata is rejected rather than guessing its meaning.
export function importRevierKml(text) {
  const parsed = parsedKml(checkedText(text, MAX_FULL_KML_BYTES));
  const metadata = kmlMetadata(parsed);
  if (!metadata.typed) {
    if (parsed.points.length) fail("Punkteinträge können nur aus einem vollständigen Jagdlatein-KML-Export übernommen werden.");
    return Object.freeze({ boundary: boundaryFromKml(parsed), facilities: Object.freeze([]), observations: Object.freeze([]) });
  }
  const facilities = [], observations = [];
  for (const placemark of parsed.placemarks) {
    const pointNodes = children(placemark, "Point"), polygonNodes = children(placemark, "Polygon"), multiNodes = children(placemark, "MultiGeometry");
    const data = extendedData(placemark);
    if ((polygonNodes.length === 1 && multiNodes.length === 0 || polygonNodes.length === 0 && multiNodes.length === 1) && pointNodes.length === 0 && Object.keys(data).length === 0) continue;
    if (pointNodes.length !== 1 || polygonNodes.length !== 0 || multiNodes.length !== 0) fail("Ein KML-Eintrag enthält keine eindeutige Geometrie.");
    const coordinateNodes = children(pointNodes[0], "coordinates");
    if (coordinateNodes.length !== 1) fail("Ein KML-Punkt enthält keine eindeutige Koordinate.");
    const positions = coordinatePositions(coordinateNodes[0], 1);
    if (positions.length !== 1) fail("Ein KML-Eintrag muss genau einen Ort enthalten.");
    const position = validatedPosition(positions[0]);
    if (data.kind === "facility" && exactKeys(data, ["kind", "id", "name", "type", "note"])) {
      facilities.push({ id: data.id, name: data.name, type: data.type, note: data.note, position });
    } else if (data.kind === "observation" && exactKeys(data, ["kind", "id", "species", "count", "observedAt", "note"]) && /^[1-9]\d{0,4}$/.test(data.count)) {
      observations.push({ id: data.id, species: data.species, count: Number(data.count), observedAt: data.observedAt, note: data.note, position });
    } else fail("Der KML-Punkteintrag entspricht keinem unterstützten Jagdlatein-Datensatz.");
  }
  if (!parsed.polygons.length && (parsed.coordinateNodes.length || metadata.boundarySource || metadata.reversal !== null)) fail("Die KML-Datei enthält Quellen- oder Ringangaben ohne eine Gebietsfläche.");
  if (!parsed.polygons.length && !facilities.length && !observations.length) fail("Die KML-Datei enthält keine Gebietsfläche oder Einträge.");
  return Object.freeze({ boundary: parsed.polygons.length ? boundaryFromKml(parsed, metadata.reversal) : null,
    facilities: validatedFacilities(facilities), observations: validatedObservations(observations), ...(metadata.boundarySource ? { boundarySource: metadata.boundarySource } : {}) });
}

function boundsOf(boundary) {
  return revierGeometryInfo(boundary).bounds;
}

export function getRevierBounds(boundary) {
  try { return boundsOf(validatedBoundary(boundary)); } catch { return null; }
}

export function boundaryPreview(boundary) {
  try {
    const shape = validatedBoundary(boundary), bounds = boundsOf(shape);
    const width = bounds.east - bounds.west, height = bounds.north - bounds.south;
    const scale = Math.min(284 / width, 164 / height);
    const left = (320 - width * scale) / 2, top = (200 - height * scale) / 2;
    // Schematic longitude/latitude preview only, not a survey or area measure.
    const mapped = revierGeometryInfo(shape).polygons.map(polygon => polygon.map(ring => ring.map(([longitude, latitude]) =>
      `${(left + (longitude - bounds.west) * scale).toFixed(2)},${(top + (bounds.north - latitude) * scale).toFixed(2)}`)));
    const points = shape.type === "Polygon" && shape.coordinates.length === 1 ? mapped[0][0].join(" ") : null;
    const path = mapped.flatMap(polygon => polygon.map(ring => `M${ring.join(" L")} Z`)).join(" ");
    return Object.freeze({ points, path, fillRule: "evenodd", viewBox: "0 0 320 200", bounds });
  } catch { return null; }
}

function xmlEscape(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

export function exportRevierKml(territory) {
  if (!record(territory) || !validName(territory.name)) fail("Der Gebietsname fehlt oder ist ungültig.");
  const boundary = territory.boundary === null ? null : validatedBoundary(territory.boundary);
  const facilities = validatedFacilities(Object.hasOwn(territory, "facilities") ? territory.facilities : []);
  const observations = validatedObservations(Object.hasOwn(territory, "observations") ? territory.observations : []);
  const profile = normalizeExamProfile(territory);
  const boundarySource = Object.hasOwn(territory, "boundarySource") ? normalizeRevierBoundarySource(territory.boundarySource, profile) : null;
  if (Object.hasOwn(territory, "boundarySource") && (!profile || !boundary || !boundarySource)) fail("Die Herkunftsangabe passt nicht zu dieser Gebietsfläche.");
  if (!boundary && !facilities.length && !observations.length) fail("Das Gebiet hat noch keine Fläche oder Ortsangaben zum Exportieren.");
  const name = xmlEscape(territory.name.trim());
  const dataBlock = fields => `<ExtendedData>${Object.entries(fields).map(([key, value]) => `<Data name="${key}"><value>${xmlEscape(String(value))}</value></Data>`).join("")}</ExtendedData>`;
  const metadata = { jagdlateinSchema: "1" };
  let polygonXml = "";
  if (boundary) {
    const info = revierGeometryInfo(boundary), reversal = [];
    const polygons = info.polygons.map((polygon, p) => `<Polygon><tessellate>1</tessellate><altitudeMode>clampToGround</altitudeMode>${polygon.map((ring, r) => {
      // KML's right-hand rule makes exterior faces visible. Store only the
      // bounded reversal mask so our import restores the exact original order.
      const reverse = r === 0 ? info.areaSigns[p][r] < 0 : info.areaSigns[p][r] > 0; reversal.push(reverse ? "1" : "0");
      const tag = r === 0 ? "outerBoundaryIs" : "innerBoundaryIs", output = reverse ? [...ring].reverse() : ring;
      return `<${tag}><LinearRing><coordinates>${output.map(point => point.join(",")).join(" ")}</coordinates></LinearRing></${tag}>`;
    }).join("")}</Polygon>`);
    if (reversal.includes("1")) metadata.jagdlateinRingReversal = reversal.join("");
    const geometryXml = boundary.type === "MultiPolygon" ? `<MultiGeometry>${polygons.join("")}</MultiGeometry>` : polygons[0];
    polygonXml = `<Placemark><name>${name}</name><visibility>1</visibility><Style><LineStyle><color>ff6bc7f4</color><width>4</width></LineStyle><PolyStyle><color>183b652b</color><fill>1</fill><outline>1</outline></PolyStyle></Style>${geometryXml}</Placemark>`;
  }
  let description = "Selbst erfasste Gebietsgrenze und Einträge; keine amtliche Reviergrenze. Als Google-Earth-Projekt speichern und die Revierebene eingeschaltet lassen.";
  if (boundarySource) {
    metadata.jagdlateinBoundarySource = JSON.stringify(boundarySource);
    const notices = getRevierBoundaryNotices(boundarySource);
    description = `${boundarySource.changed ? "Bearbeitete Grenzskizze" : "Übernommene Grenzskizze"}. Herkunft: ${notices.title}; Objekt ${notices.featureId}; ${getRevierBoundaryDateLabel(notices.sourceId)} ${notices.datasetDate}; Abrufangabe ${notices.fetchedAt}. ${notices.attribution}. Lizenz: ${notices.license}. ${["CC BY 4.0", "Datenlizenz Deutschland – Namensnennung – Version 2.0"].includes(notices.license) ? `Lizenznachweis: ${notices.licenseUrl}. ` : ["ch-sh-jagdreviere-20261125", "ch-so-jagdreviere-20230301", "ch-ag-jagdreviere-20190101"].includes(notices.sourceId) ? `Nutzungsnachweis: ${notices.licenseUrl}. ` : ""}Quelle: ${notices.url}. Nutzungsbedingungen für die weitere Nutzung und Weitergabe: ${notices.termsUrl}. ${notices.description} Eigene Einrichtungen, Sichtungen und Änderungen sind keine amtlichen Angaben. Als Google-Earth-Projekt speichern und die Revierebene eingeschaltet lassen.`;
  }
  const pointXml = (title, data, position) => `<Placemark><name>${xmlEscape(title)}</name><visibility>1</visibility>${dataBlock(data)}<Point><coordinates>${position.join(",")}</coordinates></Point></Placemark>`;
  const facilityXml = facilities.map(({ position, inspection, ...facility }) => pointXml(facility.name, { kind: "facility", ...facility }, position)).join("");
  const observationXml = observations.map(({ position, ...observation }) => pointXml(`Sichtung: ${observation.species} · ${observation.observedAt}`, { kind: "observation", ...observation }, position)).join("");
  const output = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${name}</name><visibility>1</visibility><description>${xmlEscape(description)}</description>${dataBlock(metadata)}${polygonXml}${facilityXml}${observationXml}</Document></kml>\n`;
  if (new TextEncoder().encode(output).length > MAX_FULL_KML_BYTES) fail("Der vollständige KML-Export überschreitet 1 MiB und wird nicht gekürzt.");
  return output;
}
