import { revierCoordinateText } from "./revier-coordinate-text";
import { revierGeometryInfo } from "./revier-geometry";
import { normalizeRevierDocumentSource, getRevierBoundaryNotices, getRevierBoundaryDateLabel } from "./revier-provenance";
import { normalizeRevierPlan, REVIER_PLAN_TIME_ZONE } from "./revier-planning";

// Use one canvas for the entire document, even on phones with a long roster.
// Only locally rendered pixels enter the PDF. No map tiles, form values,
// hidden layers, clickable actions or user-controlled PDF syntax.
const W = 595, H = 842, LEFT = 34, RIGHT = W - LEFT, WIDTH = W - LEFT * 2;
const green = "#15493e", ink = "#18322b", muted = "#405f56", pale = "#eff5f0", gold = "#f4c45f";

function assemblePdf(images, width, height) {
  const parts = [], offsets = [0];
  let size = 0;
  function add(value) {
    // All PDF control data is ASCII. Binary JPEG data is already a Blob.
    parts.push(value);
    size += typeof value === "string" ? value.length : value.size;
  }
  function object(content, image) {
    offsets.push(size);
    add(`${offsets.length - 1} 0 obj\n${content}\n`);
    if (image) { add("stream\n"); add(image); add("\nendstream\n"); }
    add("endobj\n");
  }
  add("%PDF-1.4\n");
  object("<< /Type /Catalog /Pages 2 0 R >>");
  object(`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_, i) => `${3 + 3 * i} 0 R`).join(" ")}] >>`);
  const paint = `q ${W} 0 0 ${H} 0 0 cm /Sheet Do Q\n`;
  for (const image of images) {
    const n = offsets.length;
    object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Sheet ${n + 2} 0 R >> >> /Contents ${n + 1} 0 R >>`);
    object(`<< /Length ${paint.length} >>\nstream\n${paint}endstream`);
    object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${image.size} >>`, image);
  }
  const xref = size;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (const offset of offsets.slice(1)) add(`${String(offset).padStart(10, "0")} 00000 n \n`);
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: "application/pdf" });
}

function painter(ctx) {
  const font = (size, bold) => { ctx.font = `${bold ? 700 : 400} ${size}px Arial, sans-serif`; };
  function text(value, x, y, size, bold = false, color = ink, align = "left") {
    font(size, bold);
    ctx.fillStyle = color; ctx.textAlign = align;
    ctx.fillText(value, x, y);
  }
  function wrap(value, width, size, bold = false) {
    font(size, bold);
    const lines = [];
    let line = "";
    for (const word of value.trim().split(/\s+/)) {
      if (line && ctx.measureText(line + " " + word).width > width) { lines.push(line); line = ""; }
      if (line) line += " ";
      for (const char of word) {
        if (line && ctx.measureText(line + char).width > width) { lines.push(line); line = ""; }
        line += char;
      }
    }
    return [...lines, line];
  }
  function box(x, y, width, height, color) {
    ctx.fillStyle = color; ctx.fillRect(x, y, width, height);
  }
  function dot(x, y, radius, color) {
    ctx.beginPath(); ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color; ctx.fill();
  }
  return { ctx, text, wrap, box, dot };
}

function sketch({ ctx, text, box, dot }, stands, boundary, top) {
  const height = 224, polygons = boundary ? revierGeometryInfo(boundary).polygons : [];
  const points = [...polygons.flat(2), ...stands.map(stand => stand.point)];
  const lons = points.map(p => p[0]), lats = points.map(p => p[1]);
  const west = Math.min(...lons), east = Math.max(...lons), south = Math.min(...lats), north = Math.max(...lats);
  const ratio = Math.cos((south + north) * Math.PI / 360);
  const scale = Math.min((WIDTH - 50) / ((east - west) * ratio), (height - 38) / (north - south), 1e8);
  const project = ([lng, lat]) => [W / 2 + (lng - (east + west) / 2) * scale * ratio, top + height / 2 + ((north + south) / 2 - lat) * scale];
  box(LEFT, top, WIDTH, height, pale);
  for (const polygon of polygons) {
    ctx.beginPath();
    for (const ring of polygon) {
      ring.forEach((point, i) => i ? ctx.lineTo(...project(point)) : ctx.moveTo(...project(point)));
      ctx.closePath();
    }
    ctx.fillStyle = "#d4e8db"; ctx.fill("evenodd");
    ctx.lineWidth = 1.2; ctx.strokeStyle = "#60957b"; ctx.stroke();
  }

  // Keep the dots at the projected points. If a dense group cannot be
  // labelled clearly, key its members to the same letter in the roster.
  const markers = stands.map(({ number, point }) => ({ number, point: project(point) }));
  const groups = [], refs = new Map(), slots = [];
  for (const marker of markers) {
    const [x, y] = marker.point;
    const close = groups.find(({ point }) => Math.hypot(point[0] - x, point[1] - y) < 9);
    if (close) close.members.push(marker);
    else groups.push({ point: marker.point, members: [marker] });
  }
  for (let x = LEFT + 14; x <= RIGHT - 14; x += 24) {
    for (let y = top + 15; y <= top + height - 14; y += 24) slots.push([x, y]);
  }
  let count = 0;
  for (const group of groups) {
    const { point: [px, py], members } = group;
    group.key = String(members[0].number);
    if (members.length > 1) {
      group.key = (count >= 26 ? "A" : "") + String.fromCharCode(65 + count++ % 26);
      for (const member of members) refs.set(member.number, group.key);
    }
    let best, cost = Infinity;
    for (const slot of slots) {
      const [x, y] = slot;
      const distance = Math.hypot(x - px, y - py);
      if (distance >= cost) continue;
      const score = distance + (markers.some(({ point }) => Math.hypot(point[0] - x, point[1] - y) < 14) ? 500 : 0);
      if (score < cost) { best = slot; cost = score; }
    }
    slots.splice(slots.indexOf(best), 1);
    group.slot = best;
    for (const { point } of members) {
      ctx.beginPath(); ctx.moveTo(...point); ctx.lineTo(...best);
      ctx.strokeStyle = green; ctx.lineWidth = 0.8; ctx.stroke();
    }
  }
  for (const { point: [x, y] } of markers) { dot(x, y, 3.4, green); dot(x, y, 2.2, gold); }
  for (const { key, slot: [x, y], members } of groups) {
    dot(x, y, 10, members.length > 1 ? "#7c4619" : green);
    text(key, x, y + 3.3, key.length > 2 ? 9 : 10, true, "white", "center");
  }
  text("Gelbe Punkte zeigen die geplanten Standplätze. Die Skizze ist keine Grenzbestätigung.", LEFT, top + height + 15, 10, false, muted);
  if (refs.size) text("Gleiche Buchstaben in der Liste kennzeichnen nahe beieinanderliegende Standplätze.", LEFT, top + height + 29, 10, true, "#7c4619");
  return { refs, bottom: top + height + (refs.size ? 14 : 0) };
}

function when(value) {
  return `${value.slice(0, 10).split("-").reverse().join(".")} · ${value.slice(11)}`;
}

// Explicit null means an organiser's sheet. Missing or stale recipient IDs
// must never fall back to printing the complete roster.
export async function createStandPdf({ plan: input, territory, standId, isCurrent = () => true }) {
  function ensureCurrent() {
    if (isCurrent() !== true) throw new Error("PDF-Erstellung abgebrochen.");
  }
  ensureCurrent();
  const plan = normalizeRevierPlan(input, territory.id);
  const stands = plan.stands || [];
  const personal = standId !== null;
  const selected = personal && stands.find(stand => stand.id === standId);
  if (!stands.length || (personal && !selected?.point)) throw new Error("Bitte zuerst einen Stand zuweisen.");
  const canvas = document.createElement("canvas");
  canvas.width = W * 3; canvas.height = H * 3;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx || !canvas.toBlob) {
    canvas.width = canvas.height = 0;
    throw new Error("PDF-Erstellung wird auf diesem Gerät nicht unterstützt.");
  }
  const images = [], pen = painter(ctx);
  const { box, text, wrap } = pen;
  ctx.scale(3, 3);
  let y;
  function start() {
    box(0, 0, W, H, "white");
    box(LEFT, 32, WIDTH, 3, green); box(LEFT, 32, 57, 3, gold);
    text("JAGDLATEIN", LEFT, 56, 12, true, green);
    text(personal ? "PERSÖNLICHES STANDBLATT" : "JAGDLEITUNG  /  VERTRAULICH", RIGHT, 56, 10, true, green, "right");
    y = 77;
    for (const line of wrap(plan.title, WIDTH, 22, true)) {
      text(line, LEFT, y + 16, 22, true); y += 26;
    }
    const start = plan.startsAt ? when(plan.startsAt) : "Termin noch offen";
    const end = plan.endsAt ? "  bis  " + when(plan.endsAt) : "";
    text(`${start}${end}  ·  ${REVIER_PLAN_TIME_ZONE}`, LEFT, y + 14, 12, true, muted);
    y += 34;
  }
  async function detail(key, value) {
    const rows = wrap(value || "Noch offen", WIDTH - 115, 12);
    if (y + rows.length * 16 + 9 > 773) { await finish(); start(); }
    text(key, LEFT, y + 10, 11, true, muted);
    rows.forEach((line, i) => text(line, LEFT + 114, y + 10 + 16 * i, 12));
    y += rows.length * 16 + 9;
  }
  async function finish() {
    ensureCurrent();
    box(LEFT, 790, WIDTH, 1, "#c7d8ce");
    text("Geplante Standplätze · Keine Live-Ortung · Änderungen mit der Jagdleitung klären.", LEFT, 807, 10, false, muted);
    text(String(images.length + 1), RIGHT, 807, 11, true, green, "right");
    const image = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.94));
    ensureCurrent();
    if (image?.type !== "image/jpeg" || !image.size) throw new Error("Das Standblatt konnte nicht erstellt werden.");
    images.push(image);
  }
  try {
    start();
    if (personal) {
      const { number, name, label, point } = selected;
      const names = wrap(name, WIDTH - 40, 21, true), labels = label ? wrap(label, WIDTH - 40, 15) : [];
      const height = 79 + names.length * 26 + labels.length * 20;
      box(LEFT, y, WIDTH, height, green);
      text(`STAND ${number}`, LEFT + 20, y + 31, 14, true, gold);
      y += 45;
      for (const line of names) { text(line, LEFT + 20, y + 17, 21, true, "white"); y += 26; }
      for (const line of labels) { text(line, LEFT + 20, y + 18, 15, false, "white"); y += 20; }
      y += 34;
      box(LEFT, y, WIDTH, 72, pale);
      text("WGS84   /   Breite, Länge", LEFT + 20, y + 22, 11, true, muted);
      text(revierCoordinateText(point), LEFT + 20, y + 51, 18, true, ink);
      y += 104;
      await detail("Treffpunkt", plan.meeting);
      await detail("Kontakt", plan.contact);
      if (y < 641) {
        text("Eigene Notizen", LEFT, y + 32, 12, true, green);
        for (let line = y + 67; line < Math.min(775, y + 268); line += 32) box(LEFT, line, WIDTH, 0.6, "#c7d8ce");
      }
    } else {
      await detail("Revier", territory.name);
      await detail("Treffpunkt", plan.meeting);
      await detail("Kontakt", plan.contact);
      const marked = stands.filter(stand => stand.point);
      const source = marked.length && territory.boundary && territory.boundarySource ? getRevierBoundaryNotices(normalizeRevierDocumentSource(territory.boundarySource, territory)) : null;
      if (marked.length && territory.boundarySource && !source) throw new Error("Die Herkunft der Reviergrenze fehlt.");
      if (y + (marked.length ? 304 : 42) > 773) { await finish(); start(); }
      y += 10;
      text(`Markierte Standplätze  ·  ${marked.length} / ${stands.length}`, LEFT, y + 11, 14, true, green);
      let chart;
      if (marked.length) {
        text("Lageskizze · Norden oben", RIGHT, y + 11, 10, true, muted, "right");
        chart = sketch(pen, marked, territory.boundary, y + 24);
        y = chart.bottom;
      }
      y += 32;
      let header = true;
      for (const { number, name, label, point } of stands) {
        const cells = [
          [LEFT + 38, wrap(name, 146, 11, true)],
          [LEFT + 193, wrap(label || "-", 120, 11)],
          [LEFT + 323, wrap(point ? revierCoordinateText(point) : "Noch offen", 155, 11)],
        ];
        const ref = chart?.refs.get(number);
        const height = 15 + 14 * Math.max(ref ? 2 : 1, ...cells.map(([, lines]) => lines.length));
        if (y + height + (header ? 27 : 0) > 773) { await finish(); start(); header = true; }
        if (header) {
          box(LEFT, y, WIDTH, 25, green);
          for (const [x, value] of [[6, "Nr."], [38, "Name"], [193, "Standplatz"], [323, "WGS84 · Breite, Länge"], [482, "Vor Ort"]]) {
            text(value, LEFT + x, y + 16, 10, true, "white");
          }
          y += 27; header = false;
        }
        text(String(number), LEFT + 6, y + 17, 11, true, green);
        if (ref) text(ref, LEFT + 6, y + 31, 10, true, "#7c4619");
        cells.forEach(([x, rows], col) => rows.forEach((line, i) => text(line, x, y + 17 + 14 * i, 11, col === 0, col === 2 && !point ? "#884714" : ink)));
        ctx.strokeStyle = muted; ctx.lineWidth = 1; ctx.strokeRect(LEFT + 490, y + 7, 12, 12);
        y += height;
        box(LEFT, y - 1, WIDTH, 0.6, "#c7d8ce");
      }
      if (source) {
        const lines = [
          `${source.changed ? "Bearbeitete" : "Übernommene"} Grenzskizze · ${source.attribution} · ${source.title}`,
          `${getRevierBoundaryDateLabel(source.sourceId)} ${source.datasetDate} · Objekt ${source.featureId} · ${source.license}`,
          ...new Set([source.url, source.licenseUrl, source.termsUrl].filter(Boolean)),
          source.description,
        ].flatMap(value => wrap(value, WIDTH, 9));
        if (y + lines.length * 12 + 24 > 773) { await finish(); start(); }
        y += 16;
        for (const line of lines) { text(line, LEFT, y + 8, 9, false, muted); y += 12; }
      }
    }
    await finish();
    return assemblePdf(images, canvas.width, canvas.height);
  } finally {
    canvas.width = canvas.height = 0;
  }
}
