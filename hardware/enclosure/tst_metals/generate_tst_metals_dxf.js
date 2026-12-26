#!/usr/bin/env node
'use strict';

/**
 * Kalaa (كلأ) — TST Metals Sheet-Metal & Fabrication 2D DXF Generator (AutoCAD R12 / AC1009)
 * Units: Millimeters (1:1 scale, $MEASUREMENT = 1, $INSUNITS = 4)
 */

const fs = require('fs');
const path = require('path');

const OUT_DIR = __dirname;
const EPS = 1e-4;

class DxfBuilder {
  constructor(name) {
    this.name = name;
    this.layers = new Map();
    this.entities = [];
    this.addLayer('CUT_OUTER', 1);
    this.addLayer('CUT_HOLES', 1);
    this.addLayer('BEND_LINES', 5);
    this.addLayer('REFERENCE', 3);
  }

  addLayer(name, aciColor) {
    this.layers.set(name, { name, color: aciColor });
  }

  addLine(x1, y1, x2, y2, layer = 'CUT_OUTER') {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < EPS) throw new Error(`${this.name}: Degenerate zero-length LINE at (${x1},${y1})`);
    this.entities.push({ type: 'LINE', layer, x1, y1, x2, y2 });
  }

  addCircle(cx, cy, r, layer = 'CUT_HOLES') {
    if (r <= EPS) throw new Error(`${this.name}: Invalid CIRCLE radius ${r}`);
    this.entities.push({ type: 'CIRCLE', layer, cx, cy, r });
  }

  addArc(cx, cy, r, startDeg, endDeg, layer = 'CUT_OUTER') {
    if (r <= EPS) throw new Error(`${this.name}: Invalid ARC radius ${r}`);
    this.entities.push({ type: 'ARC', layer, cx, cy, r, startDeg, endDeg });
  }

  addRoundedRect(x0, y0, w, h, r, layer = 'CUT_OUTER') {
    if (r <= 0) {
      this.addLine(x0, y0, x0 + w, y0, layer);
      this.addLine(x0 + w, y0, x0 + w, y0 + h, layer);
      this.addLine(x0 + w, y0 + h, x0, y0 + h, layer);
      this.addLine(x0, y0 + h, x0, y0, layer);
      return;
    }
    if (2 * r >= w || 2 * r >= h) {
      throw new Error(`${this.name}: Corner radius ${r} too large for ${w}x${h}`);
    }
    const x1 = x0 + w;
    const y1 = y0 + h;
    this.addLine(x0 + r, y0, x1 - r, y0, layer);
    this.addLine(x1, y0 + r, x1, y1 - r, layer);
    this.addLine(x1 - r, y1, x0 + r, y1, layer);
    this.addLine(x0, y1 - r, x0, y0 + r, layer);
    this.addArc(x0 + r, y0 + r, r, 180, 270, layer);
    this.addArc(x1 - r, y0 + r, r, 270, 360, layer);
    this.addArc(x1 - r, y1 - r, r, 0, 90, layer);
    this.addArc(x0 + r, y1 - r, r, 90, 180, layer);
  }

  bounds() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const push = (x, y) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    };
    for (const e of this.entities) {
      if (e.type === 'LINE') {
        push(e.x1, e.y1);
        push(e.x2, e.y2);
      } else if (e.type === 'CIRCLE' || e.type === 'ARC') {
        push(e.cx - e.r, e.cy - e.r);
        push(e.cx + e.r, e.cy + e.r);
      }
    }
    return { minX, minY, maxX, maxY };
  }

  toDxfString() {
    const b = this.bounds();
    const out = [];
    const pair = (code, val) => {
      out.push(String(code).padStart(3, ' '));
      out.push(typeof val === 'number' ? Number(val.toFixed(4)).toString() : String(val));
    };

    pair(0, 'SECTION');
    pair(2, 'HEADER');
    pair(9, '$ACADVER'); pair(1, 'AC1009');
    pair(9, '$MEASUREMENT'); pair(70, 1);
    pair(9, '$INSUNITS'); pair(70, 4);
    pair(9, '$EXTMIN'); pair(10, b.minX); pair(20, b.minY); pair(30, 0);
    pair(9, '$EXTMAX'); pair(10, b.maxX); pair(20, b.maxY); pair(30, 0);
    pair(0, 'ENDSEC');

    pair(0, 'SECTION');
    pair(2, 'TABLES');
    pair(0, 'TABLE');
    pair(2, 'LAYER');
    pair(70, this.layers.size);
    for (const layer of this.layers.values()) {
      pair(0, 'LAYER');
      pair(2, layer.name);
      pair(70, 0);
      pair(62, layer.color);
      pair(6, layer.name === 'BEND_LINES' ? 'DASHED' : 'CONTINUOUS');
    }
    pair(0, 'ENDTAB');
    pair(0, 'ENDSEC');

    pair(0, 'SECTION');
    pair(2, 'ENTITIES');
    for (const e of this.entities) {
      if (e.type === 'LINE') {
        pair(0, 'LINE');
        pair(8, e.layer);
        pair(10, e.x1); pair(20, e.y1); pair(30, 0);
        pair(11, e.x2); pair(21, e.y2); pair(31, 0);
      } else if (e.type === 'CIRCLE') {
        pair(0, 'CIRCLE');
        pair(8, e.layer);
        pair(10, e.cx); pair(20, e.cy); pair(30, 0);
        pair(40, e.r);
      } else if (e.type === 'ARC') {
        pair(0, 'ARC');
        pair(8, e.layer);
        pair(10, e.cx); pair(20, e.cy); pair(30, 0);
        pair(40, e.r);
        pair(50, e.startDeg);
        pair(51, e.endDeg);
      }
    }
    pair(0, 'ENDSEC');
    pair(0, 'EOF');
    return out.join('\n') + '\n';
  }
}

function parseAndVerifyDxf(filePath) {
  const raw = fs.readFileSync(filePath, 'utf8').trim().split(/\r?\n/);
  if (raw.length % 2 !== 0) throw new Error(`${filePath}: Odd line count (${raw.length})`);

  const pairs = [];
  for (let i = 0; i < raw.length; i += 2) {
    pairs.push([parseInt(raw[i].trim(), 10), raw[i + 1].trim()]);
  }
  if (pairs[pairs.length - 1][0] !== 0 || pairs[pairs.length - 1][1] !== 'EOF') {
    throw new Error(`${filePath}: Missing EOF marker`);
  }

  let inEntities = false;
  const entities = [];
  let cur = null;

  for (const [code, val] of pairs) {
    if (code === 2 && val === 'ENTITIES') { inEntities = true; continue; }
    if (inEntities && code === 0 && val === 'ENDSEC') {
      if (cur) entities.push(cur);
      cur = null;
      inEntities = false;
      continue;
    }
    if (!inEntities) continue;
    if (code === 0) {
      if (cur) entities.push(cur);
      cur = { type: val };
    } else if (cur) {
      if (code === 8) cur.layer = val;
      if (code === 10) cur.x1 = parseFloat(val);
      if (code === 20) cur.y1 = parseFloat(val);
      if (code === 11) cur.x2 = parseFloat(val);
      if (code === 21) cur.y2 = parseFloat(val);
      if (code === 40) cur.r = parseFloat(val);
      if (code === 50) cur.startDeg = parseFloat(val);
      if (code === 51) cur.endDeg = parseFloat(val);
    }
  }

  const lines = entities.filter(e => e.type === 'LINE');
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      const a = lines[i], b = lines[j];
      if (a.layer !== b.layer) continue;
      const dx1 = a.x2 - a.x1, dy1 = a.y2 - a.y1;
      const dx2 = b.x2 - b.x1, dy2 = b.y2 - b.y1;
      const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      if (cross > 1e-3) continue;
      const lenA = Math.hypot(dx1, dy1);
      const dist = Math.abs((b.x1 - a.x1) * dy1 - (b.y1 - a.y1) * dx1) / lenA;
      if (dist > 1e-3) continue;
      const ux = dx1 / lenA, uy = dy1 / lenA;
      const proj = (x, y) => (x - a.x1) * ux + (y - a.y1) * uy;
      const aMin = 0, aMax = lenA;
      const bP1 = proj(b.x1, b.y1), bP2 = proj(b.x2, b.y2);
      const bMin = Math.min(bP1, bP2), bMax = Math.max(bP1, bP2);
      if (Math.min(aMax, bMax) - Math.max(aMin, bMin) > 1e-3) {
        throw new Error(`${filePath}: Overlapping LINE entities #${i} and #${j} on layer ${a.layer}`);
      }
    }
  }

  const circles = entities.filter(e => e.type === 'CIRCLE' && e.layer === 'CUT_HOLES');
  for (let i = 0; i < circles.length; i++) {
    for (let j = i + 1; j < circles.length; j++) {
      const a = circles[i], b = circles[j];
      const d = Math.hypot(a.x1 - b.x1, a.y1 - b.y1);
      if (d < a.r + b.r + 0.5) {
        throw new Error(
          `${filePath}: Overlapping/too-close CUT_HOLES circles (${a.x1},${a.y1},r=${a.r}) and (${b.x1},${b.y1},r=${b.r}), dist=${d.toFixed(2)}mm`
        );
      }
    }
  }

  const arcs = entities.filter(e => e.type === 'ARC');
  for (let i = 0; i < arcs.length; i++) {
    for (let j = i + 1; j < arcs.length; j++) {
      const a = arcs[i], b = arcs[j];
      if (
        a.layer === b.layer &&
        Math.hypot(a.x1 - b.x1, a.y1 - b.y1) < EPS &&
        Math.abs(a.r - b.r) < EPS &&
        Math.abs(a.startDeg - b.startDeg) < EPS &&
        Math.abs(a.endDeg - b.endDeg) < EPS
      ) {
        throw new Error(`${filePath}: Duplicate ARC entities #${i} and #${j}`);
      }
    }
  }

  return {
    totalEntities: entities.length,
    lines: lines.length,
    circles: entities.filter(e => e.type === 'CIRCLE').length,
    arcs: arcs.length,
  };
}

function buildControllerFaceplate() {
  const dxf = new DxfBuilder('kalaa_tst_faceplate_190x110');
  dxf.addRoundedRect(0, 0, 190, 110, 8, 'CUT_OUTER');
  for (const [cx, cy] of [[8, 8], [182, 8], [8, 102], [182, 102]]) {
    dxf.addCircle(cx, cy, 2.1, 'CUT_HOLES');
  }
  dxf.addCircle(165, 89, 2.5, 'CUT_HOLES');
  return dxf;
}

function buildPumpShelf() {
  const dxf = new DxfBuilder('kalaa_tst_pump_shelf_220x62');
  dxf.addRoundedRect(0, 0, 220, 62, 4, 'CUT_OUTER');
  const pumpXs = [27.5, 82.5, 137.5, 192.5];
  const pumpY = 31.0;
  for (const cx of pumpXs) {
    dxf.addCircle(cx, pumpY, 18.1, 'CUT_HOLES');
    dxf.addCircle(cx, pumpY - 22.0, 1.7, 'CUT_HOLES');
    dxf.addCircle(cx, pumpY + 22.0, 1.7, 'CUT_HOLES');
    dxf.addCircle(cx - 22.0, pumpY, 1.7, 'CUT_HOLES');
    dxf.addCircle(cx + 22.0, pumpY, 1.7, 'CUT_HOLES');
  }
  for (const [cx, cy] of [[8, 8], [212, 8], [8, 54], [212, 54]]) {
    dxf.addCircle(cx, cy, 2.25, 'CUT_HOLES');
  }
  return dxf;
}

function buildCabinetDoor() {
  const dxf = new DxfBuilder('kalaa_tst_cabinet_door_646x366');
  dxf.addLine(4, 0, 642, 0, 'CUT_OUTER');
  dxf.addLine(646, 4, 646, 362, 'CUT_OUTER');
  dxf.addLine(0, 362, 0, 4, 'CUT_OUTER');
  dxf.addLine(642, 366, 383, 366, 'CUT_OUTER');
  dxf.addLine(383, 366, 383, 356, 'CUT_OUTER');
  dxf.addArc(379, 356, 4, 270, 360, 'CUT_OUTER');
  dxf.addLine(379, 352, 267, 352, 'CUT_OUTER');
  dxf.addArc(267, 356, 4, 180, 270, 'CUT_OUTER');
  dxf.addLine(263, 356, 263, 366, 'CUT_OUTER');
  dxf.addLine(263, 366, 4, 366, 'CUT_OUTER');
  dxf.addArc(4, 4, 4, 180, 270, 'CUT_OUTER');
  dxf.addArc(642, 4, 4, 270, 360, 'CUT_OUTER');
  dxf.addArc(642, 362, 4, 0, 90, 'CUT_OUTER');
  dxf.addArc(4, 362, 4, 90, 180, 'CUT_OUTER');

  for (const hy of [70, 296]) {
    dxf.addCircle(22, hy - 16, 2.25, 'CUT_HOLES');
    dxf.addCircle(22, hy + 16, 2.25, 'CUT_HOLES');
  }
  dxf.addCircle(624, 70, 2.1, 'CUT_HOLES');
  dxf.addCircle(624, 296, 2.1, 'CUT_HOLES');
  return dxf;
}

function buildDryWetBulkhead() {
  const dxf = new DxfBuilder('kalaa_tst_dry_wet_bulkhead_320x406_flat');
  dxf.addRoundedRect(0, 0, 320, 406, 3, 'CUT_OUTER');
  dxf.addLine(3, 20, 317, 20, 'BEND_LINES');
  dxf.addLine(3, 386, 317, 386, 'BEND_LINES');
  for (const fx of [45, 275]) {
    dxf.addCircle(fx, 10, 2.75, 'CUT_HOLES');
    dxf.addCircle(fx, 396, 2.75, 'CUT_HOLES');
  }
  for (const [bx, by] of [[70, 245], [250, 245], [70, 345], [250, 345]]) {
    dxf.addCircle(bx, by, 2.25, 'CUT_HOLES');
  }
  dxf.addCircle(160, 155, 11.0, 'CUT_HOLES');
  dxf.addRoundedRect(60, 235, 200, 120, 6, 'REFERENCE');
  return dxf;
}

function buildRackElevation() {
  const dxf = new DxfBuilder('kalaa_tst_rack_front_elevation_650x1250');
  // Left & Right 25x25 mm uprights (Z = 60..1250 mm above floor; 0..60 mm = 50 mm casters)
  dxf.addRoundedRect(0, 60, 25, 1190, 0, 'REFERENCE');
  dxf.addRoundedRect(625, 60, 25, 1190, 0, 'REFERENCE');
  // Top canopy hood cross-bar horizontal rails (between X=25..625, no duplicate vertical overlaps)
  dxf.addLine(25, 1250, 625, 1250, 'REFERENCE');
  dxf.addLine(25, 1225, 625, 1225, 'REFERENCE');
  // Bottom cabinet shell horizontal rails (Y=60 and Y=430)
  dxf.addLine(25, 60, 625, 60, 'REFERENCE');
  dxf.addLine(25, 430, 625, 430, 'REFERENCE');
  // Oak-laminate top deck overhanging front outline (offset Y=431..449 so zero overlap with Y=430)
  dxf.addLine(25, 448, 625, 448, 'REFERENCE');
  // 3x Square 100x50 mm white NFT channel shelf levels (Y=520..570, 780..830, 1040..1090)
  for (const ty of [520, 780, 1040]) {
    dxf.addLine(25, ty, 625, ty, 'REFERENCE');
    dxf.addLine(25, ty + 50, 625, ty + 50, 'REFERENCE');
  }
  // 4x Lockable 50 mm caster wheels (front two shown at X=55 & X=595, Y=25, Ø50 mm)
  dxf.addCircle(55, 25, 25, 'REFERENCE');
  dxf.addCircle(595, 25, 25, 'REFERENCE');
  return dxf;
}

function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const parts = [
    buildControllerFaceplate(),
    buildPumpShelf(),
    buildCabinetDoor(),
    buildDryWetBulkhead(),
    buildRackElevation(),
  ];

  console.log('=== Kalaa TST Metals DXF Export & Verification ===');
  for (const part of parts) {
    const filePath = path.join(OUT_DIR, `${part.name}.dxf`);
    fs.writeFileSync(filePath, part.toDxfString(), 'utf8');
    const stats = parseAndVerifyDxf(filePath);
    const b = part.bounds();
    console.log(
      `[PASS] ${part.name}.dxf | ${(b.maxX - b.minX).toFixed(1)} x ${(b.maxY - b.minY).toFixed(1)} mm | ` +
      `entities=${stats.totalEntities} (L:${stats.lines}, C:${stats.circles}, A:${stats.arcs}) | 0 overlaps`
    );
  }
  console.log('All 5 DXF files generated and verified cleanly.');
}

main();
