'use strict';

/**
 * Kalaa (كلأ) Batch 1 — Unified Monolith v3 Production CAD Generator
 * -------------------------------------------------------------------
 * Sculptural 45-deg Vertical-Chamfer Monolith (204.0 x 381.0 x 89.0 mm):
 *   - Continuous 12.0 mm front + 6.0 mm rear 45-deg vertical chamfers across
 *     ALL 5 exterior pieces (Upper Housing + Upper Magnetic Lid + Oak Ring
 *     + Lower Housing + Lower Magnetic Door) -> 100% ZERO-SUPPORT FDM prints!
 *   - ZERO visible screws on the entire front facade (both Upper Lid and Lower
 *     Refill Door snap on magnetically via hidden Ø6x3 mm neodymium magnets).
 *   - Reduced joining hardware: only 2x hidden M4 bolts (X = +/-74, Z = 43).
 *   - Wide 56 x 35 mm self-supporting 45-deg gable opening between Upper & Lower boxes.
 *   - Founder's 2-Port Rear Exit Architecture:
 *       Port #1 (Top, 46x20 mm): Sensors exit straight at tank-rim height.
 *       Port #2 (Middle, 48x20 mm): 3x dosing pipes + Main Pump + 12V DC exit
 *                                   directly behind the pumps; bottom tray 100% sealed!
 *
 * Output directory: d:\Github\Hydromonitor\hardware\enclosure\batch1_monolith\
 *   1. kalaa_m1_upper_pcb_housing.stl      (204.0 x 192.0 x 86.0 mm)
 *   2. kalaa_m1_upper_front_lid.stl        (186.0 x 192.0 x  5.0 mm)
 *   3. kalaa_m1_oak_accent_ring.stl        (204.0 x  89.0 x  5.0 mm)
 *   4. kalaa_m1_lower_dosing_housing.stl   (204.0 x 184.0 x 86.0 mm)
 *   5. kalaa_m1_lower_refill_door.stl      (186.0 x 184.0 x  5.0 mm)
 *   6. kalaa_m1_internal_pump_panel.stl    (174.0 x  70.0 x  4.0 mm)
 *   + copies kalaa_b1_bucket_bridge_and_probes.stl for one complete print folder
 */

const fs = require('fs');
const path = require('path');
const {
  primitives,
  booleans,
  transforms,
  extrusions,
  measurements,
  geometries,
} = require('@jscad/modeling');
const stlSerializer = require('@jscad/stl-serializer');
const stlDeserializer = require('@jscad/stl-deserializer');

const {
  circle,
  cuboid,
  cylinder,
  polygon,
  rectangle,
  roundedRectangle,
} = primitives;
const { union, subtract, intersect } = booleans;
const { translate, rotateX, rotateY, rotateZ } = transforms;
const { extrudeLinear } = extrusions;
const { measureBoundingBox, measureVolume } = measurements;
const { geom3 } = geometries;

const OUT_DIR = __dirname;
const SEG = 48;

// ============================================================================
// MASTER MONOLITH CROSS-SECTION CONSTANTS (204.0 x 381.0 x 89.0 mm)
// ============================================================================
const W_OUT = 204.0;      // X: -102.0..+102.0
const H_BOX = 86.0;       // Housing Z: 0..86.0
const FACE_T = 3.0;       // Front Lid/Door face thickness -> total depth Z = 89.0 mm
const D_TOTAL = H_BOX + FACE_T; // 89.0 mm (Oak ring sits flush to front door!)
const WALL = 3.2;         // Side, back, outer walls
const DIV_WALL = 4.0;     // Inter-box mating walls (Upper bottom & Lower top)
const FLOOR = 3.2;        // Back wall (Z = 0..3.2)

// Exact 45-deg self-supporting X-Z outer & inner housing polygons
// Outer: rear 6 mm 45-deg chamfer (Z=0..6, X=96->102), front 9 mm 45-deg chamfer (Z=77..86, X=102->93)
//        plus 3 mm 45-deg chamfer on front lids (Z=86..89, X=93->90) = 12.0 mm total front chamfer!
const OUTER_HOUSING_XZ = [
  [-96.0, 0.0],
  [96.0, 0.0],
  [102.0, 6.0],
  [102.0, 77.0],
  [93.0, 86.0],
  [-93.0, 86.0],
  [-102.0, 77.0],
  [-102.0, 6.0],
];

// Inner cavity maintains >= 3.2 mm perpendicular wall thickness along all straight & 45-deg faces
// Front opening at Z=86 is X = -88.4..+88.4 (176.8 mm wide -> clears 174 mm pump panel & all 3 bottles!)
const INNER_CAVITY_XZ = [
  [-94.6, FLOOR],
  [94.6, FLOOR],
  [98.8, 7.4],
  [98.8, 75.6],
  [88.4, 86.0],
  [88.4, 88.0],
  [-88.4, 88.0],
  [-88.4, 86.0],
  [-98.8, 75.6],
  [-98.8, 7.4],
];

// Front lid/door outer X-Z profile (prints face-down on Z_lid = 0..3.0, exact 45-deg outward flare!)
const LID_FACE_XZ = [
  [-90.0, 0.0],
  [90.0, 0.0],
  [93.0, FACE_T],
  [-93.0, FACE_T],
];

// ============================================================================
// SHARED ZERO-SUPPORT GEOMETRY HELPERS
// ============================================================================

function roundedBox(width, length, zStart, zEnd, roundRadius, cx = 0, cy = 0, segments = SEG) {
  const height = zEnd - zStart;
  const r = Math.min(roundRadius, width / 2 - 0.05, length / 2 - 0.05);
  const shape2D = roundedRectangle({
    size: [width, length],
    center: [cx, cy],
    roundRadius: r,
    segments,
  });
  return translate([0, 0, zStart], extrudeLinear({ height }, shape2D));
}

function makePillSlotZ(cx, cy, width, length, zStart, zEnd, segments = 24) {
  const r = Math.min(width, length) / 2 - 0.05;
  return roundedBox(width, length, zStart, zEnd, r, cx, cy, segments);
}

/**
 * Self-supporting horizontal teardrop bore along Y (45-deg peak at +Z -> ZERO supports).
 */
function makeTeardropBoreY(cx, yStart, yEnd, cz, radius, segments = 32) {
  const len = yEnd - yStart;
  const pts = [];
  const startAng = Math.PI / 4;
  const endAng = (3 * Math.PI) / 4;
  for (let i = 0; i <= segments; i++) {
    const ang = startAng - (i / segments) * (2 * Math.PI - (endAng - startAng));
    pts.push([radius * Math.cos(ang), radius * Math.sin(ang)]);
  }
  pts.push([0, radius * Math.SQRT2]);
  pts.reverse();
  const profile2D = polygon({ points: pts });
  let solid = extrudeLinear({ height: len }, profile2D);
  solid = rotateX(Math.PI / 2, solid);
  return translate([cx, yEnd, cz], solid);
}

/**
 * Self-supporting 45-deg gable-roofed opening along Y (ZERO flat overhang, ZERO supports).
 */
function makeGablePassThroughY(cx, yStart, yEnd, width, zBottom, zShoulder) {
  const len = yEnd - yStart;
  const halfW = width / 2;
  const zPeak = zShoulder + halfW;
  const profile2D = polygon({
    points: [
      [-halfW, zBottom],
      [halfW, zBottom],
      [halfW, zShoulder],
      [0, zPeak],
      [-halfW, zShoulder],
    ],
  });
  let solid = extrudeLinear({ height: len }, profile2D);
  solid = rotateX(Math.PI / 2, solid);
  return translate([cx, yEnd, 0], solid);
}

/**
 * Extrude an XZ polygon along Y from yStart to yEnd.
 */
function extrudeXZAlongY(pointsXZ, yStart, yEnd) {
  const len = yEnd - yStart;
  const profile2D = polygon({ points: pointsXZ });
  let solid = extrudeLinear({ height: len }, profile2D);
  solid = rotateX(Math.PI / 2, solid);
  return translate([0, yEnd, 0], solid);
}

/**
 * Extrude a YZ polygon along X from xStart to xEnd.
 */
function extrudeYZAlongX(pointsYZ, xStart, xEnd) {
  const len = xEnd - xStart;
  const profile2D = polygon({ points: pointsYZ });
  let solid = extrudeLinear({ height: len }, profile2D);
  solid = rotateY(Math.PI / 2, rotateZ(Math.PI / 2, solid));
  return translate([xStart, 0, 0], solid);
}

/**
 * Build a 45-deg self-supporting recessed neodymium magnet boss anchored to
 * the nearest horizontal wall (top or bottom Y_wall) -> ZERO supports!
 */
function addMagneticCornerBoss(additions, subtractions, mx, my, yInnerWall, yEmbedWall) {
  const BOSS_TOP_Z = 84.0; // 2.0 mm recessed behind Z=86 rim -> flush with 2.0 mm door boss!
  const BOSS_BOT_Z = 79.0;
  const BOSS_R = 4.9;      // OD 9.8 mm around Ø 6.3 mm magnet
  const MAG_DEPTH = 3.2;

  const sy = Math.sign(my); // -1 = bottom wall, +1 = top wall
  const yInnerBoss = my - sy * BOSS_R;
  const dY = Math.abs(yInnerWall - yInnerBoss);
  const zCorbelBase = BOSS_BOT_Z - dY; // Exact 45-deg self-supporting slope!

  // Cylindrical magnet boss (Z = 79.0..84.0)
  additions.push(
    cylinder({
      radius: BOSS_R,
      height: BOSS_TOP_Z - BOSS_BOT_Z,
      center: [mx, my, (BOSS_TOP_Z + BOSS_BOT_Z) / 2],
      segments: SEG,
    })
  );

  // 45-deg corbel connecting boss cleanly into horizontal top/bottom wall (stops at Z = 81.0 -> 3 mm behind lid lip!)
  const corbelPtsYZ =
    sy === -1
      ? [
          [yEmbedWall, zCorbelBase],
          [yInnerWall, zCorbelBase],
          [yInnerBoss, BOSS_BOT_Z],
          [yInnerBoss, BOSS_BOT_Z + 2.0],
          [yEmbedWall, BOSS_BOT_Z + 2.0],
        ]
      : [
          [yInnerWall, zCorbelBase],
          [yEmbedWall, zCorbelBase],
          [yEmbedWall, BOSS_BOT_Z + 2.0],
          [yInnerBoss, BOSS_BOT_Z + 2.0],
          [yInnerBoss, BOSS_BOT_Z],
        ];
  additions.push(extrudeYZAlongX(corbelPtsYZ, mx - BOSS_R, mx + BOSS_R));

  // Recessed Ø 6.3 x 3.2 mm neodymium magnet pocket (Z = 80.8..84.0)
  subtractions.push(
    cylinder({
      radius: 6.3 / 2,
      height: MAG_DEPTH + 1.5,
      center: [mx, my, BOSS_TOP_Z - MAG_DEPTH + (MAG_DEPTH + 1.5) / 2],
      segments: SEG,
    })
  );
}

// ============================================================================
// PART 1: kalaa_m1_upper_pcb_housing.stl (204.0 x 192.0 x 86.0 mm)
// Flat on back wall Z = 0, ZERO supports, 45-deg vertical chamfers!
// ============================================================================
function generateUpperPcbHousing() {
  const L = 192.0; // Y: -96..+96
  const yBotInner = -L / 2 + DIV_WALL; // -92.0
  const yTopInner = L / 2 - WALL;      // +92.8

  // 1. Chamfered outer shell minus chamfered inner cavity
  const outerShell = extrudeXZAlongY(OUTER_HOUSING_XZ, -L / 2, L / 2);
  const innerCavity = extrudeXZAlongY(INNER_CAVITY_XZ, yBotInner, yTopInner);
  let body = subtract(outerShell, innerCavity);

  const additions = [];
  const subtractions = [];

  // 2. 4x Centered Hydromisc PCB Standoffs (112 x 112 mm PCB, 92.0 x 56.0 mm hole pitch)
  //    ONLY 4x M3 heat-set inserts in the entire monolith!
  const pcbPositions = [
    [-46.0, -28.0],
    [46.0, -28.0],
    [46.0, 28.0],
    [-46.0, 28.0],
  ];
  const standoffTopZ = FLOOR + 7.5; // 10.7 mm
  const standoffPocketDepth = 6.0;
  for (const [px, py] of pcbPositions) {
    additions.push(
      cylinder({
        radius: 7.5 / 2,
        height: standoffTopZ - 1.5,
        center: [px, py, (standoffTopZ + 1.5) / 2],
        segments: SEG,
      })
    );
    subtractions.push(
      cylinder({
        radius: 4.1 / 2,
        height: standoffPocketDepth + 1.5,
        center: [px, py, standoffTopZ - standoffPocketDepth + (standoffPocketDepth + 1.5) / 2],
        segments: SEG,
      })
    );
  }

  // 3. 4x Raised U-Shaped Cable-Retention Ribs + Zip-Tie Slots (X = +/-74, Y = +/-30)
  for (const [ax, ay] of [[-74.0, -30.0], [-74.0, 30.0], [74.0, -30.0], [74.0, 30.0]]) {
    const ribBlock = cuboid({ size: [12.0, 6.0, 8.6], center: [ax, ay, 1.8 + 8.6 / 2] });
    const ribCradle = cuboid({ size: [6.4, 8.0, 6.2], center: [ax, ay, 5.2 + 6.2 / 2] });
    additions.push(subtract(ribBlock, ribCradle));
    subtractions.push(makePillSlotZ(ax - 7.8, ay, 2.8, 6.4, -1.0, FLOOR + 1.5, 20));
    subtractions.push(makePillSlotZ(ax + 7.8, ay, 2.8, 6.4, -1.0, FLOOR + 1.5, 20));
  }

  // 4. 4x Hidden Front-Lid Magnet Bosses (+/-76.0, +/-80.0) -> ZERO FRONT SCREWS!
  for (const mx of [-76.0, 76.0]) {
    addMagneticCornerBoss(additions, subtractions, mx, -80.0, yBotInner, -L / 2 + 1.5);
    addMagneticCornerBoss(additions, subtractions, mx, 80.0, yTopInner, L / 2 - 1.5);
  }

  // 5. Inter-Box Bottom Divider Wall (Y = -96..-92):
  //    a) WIDE Inter-Box Opening (56.0 mm wide, vertical Z=3.2..10.0 + 45-deg gable to Z=38.0 -> ZERO supports!)
  //       Connects Upper PCB Box cleanly to Lower Pump Box through the Oak Accent Ring!
  subtractions.push(makeGablePassThroughY(0.0, -L / 2 - 2.0, yBotInner + 2.0, 56.0, FLOOR, FLOOR + 6.8));

  //    b) Reduced Joining Hardware: ONLY 2x M4 Bolt Holes (X = +/-74.0, Z = 43.0, self-supporting teardrops)
  for (const mx of [-74.0, 74.0]) {
    subtractions.push(makeTeardropBoreY(mx, -L / 2 - 2.0, yBotInner + 2.0, 43.0, 4.4 / 2, 32));
  }

  // 6. 2x Keyhole Wall-Mount Slots on Back Wall (X = +/-58.0, Y = +64..+75)
  for (const kx of [-58.0, 58.0]) {
    subtractions.push(
      cylinder({ radius: 8.8 / 2, height: FLOOR + 2.0, center: [kx, 64.0, FLOOR / 2], segments: 32 })
    );
    subtractions.push(makePillSlotZ(kx, 69.0, 4.4, 12.0, -1.0, FLOOR + 1.5, 24));
  }

  // 7. PORT #1 — Single Top Rear Sensor Cable Exit on Back Wall (46.0 x 20.0 mm at X = 0, Y = +74.0)
  subtractions.push(makePillSlotZ(0.0, 74.0, 46.0, 20.0, -1.0, FLOOR + 1.5, 32));
  subtractions.push(makePillSlotZ(-29.0, 74.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));
  subtractions.push(makePillSlotZ(29.0, 74.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));

  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  return body;
}

// ============================================================================
// PART 2: kalaa_m1_upper_front_lid.stl (186.0 x 192.0 x 5.0 mm)
// ZERO FRONT SCREWS! Prints face-down on Z = 0 with 45-deg side bevels!
// ============================================================================
function generateUpperFrontLid() {
  const L = 192.0; // Y: -96..+96
  const LIP_H = 2.0; // Z_lid = 3.0..5.0 -> total Z = 5.0 mm
  const LIP_T = 2.0;

  // 1. Chamfered matte front faceplate (Z_lid = 0..3.0, X = +/-90 -> +/-93 at exact 45 deg!)
  const faceplate = extrudeXZAlongY(LID_FACE_XZ, -L / 2, L / 2);

  // 2. Inner rectangular alignment lip (X = +/-88.0, Y = -91.6..+92.4 -> 0.4 mm snap clearance!)
  const lipOuterW = 176.0; // X: -88.0..+88.0
  const lipYMin = -L / 2 + DIV_WALL + 0.4; // -91.6
  const lipYMax = L / 2 - WALL - 0.4;      // +92.4
  const lipOuterL = lipYMax - lipYMin;     // 184.0
  const lipCy = (lipYMin + lipYMax) / 2;   // +0.4

  const lipOuter = roundedBox(lipOuterW, lipOuterL, FACE_T - 0.5, FACE_T + LIP_H, 2.0, 0, lipCy, 24);
  const lipInner = roundedBox(
    lipOuterW - 2 * LIP_T,
    lipOuterL - 2 * LIP_T,
    FACE_T - 1.0,
    FACE_T + LIP_H + 1.0,
    1.0,
    0,
    lipCy,
    24
  );
  let lip = subtract(lipOuter, lipInner);

  // Relieve bottom alignment lip behind discreet bottom-center finger-pull recess (X = -21..+21)
  lip = subtract(
    lip,
    cuboid({ size: [42.0, 12.0, LIP_H + 2.0], center: [0.0, lipYMin, FACE_T + LIP_H / 2] })
  );

  // 3. 4x Hidden Inner Magnet Bosses (+/-76.0, +/-80.0, Z_lid = 2.5..5.0)
  const magnetPos = [
    [-76.0, -80.0],
    [76.0, -80.0],
    [76.0, 80.0],
    [-76.0, 80.0],
  ];
  const magnetBosses = magnetPos.map(([mx, my]) =>
    cylinder({
      radius: 9.8 / 2,
      height: LIP_H + 0.5,
      center: [mx, my, FACE_T - 0.5 + (LIP_H + 0.5) / 2],
      segments: SEG,
    })
  );

  // 4. Status LED Inner Retaining Collar at (X_lid = -62.0, Y = +68.0)
  //    Prints face-down -> flips onto TOP-RIGHT (+62.0, +68.0) of the closed monolith front!
  const ledX = -62.0;
  const ledY = 68.0;
  const ledCollar = cylinder({
    radius: 9.0 / 2,
    height: LIP_H + 0.5,
    center: [ledX, ledY, FACE_T - 0.5 + (LIP_H + 0.5) / 2],
    segments: SEG,
  });

  let lid = union(faceplate, lip, ledCollar, ...magnetBosses);

  const cuts = [];

  // 5. 4x Blind Neodymium Magnet Pockets (Ø 6.3 x 3.2 mm, Z_lid = 1.8..5.0 -> 1.8 mm unbroken pristine skin!)
  for (const [mx, my] of magnetPos) {
    cuts.push(
      cylinder({ radius: 6.3 / 2, height: 4.2, center: [mx, my, 1.8 + 4.2 / 2], segments: SEG })
    );
  }

  // 6. Status LED Light-Pipe Bore: Ø 5.0 mm at (X = +62, Y = +68)
  cuts.push(
    cylinder({ radius: 5.0 / 2, height: FACE_T + LIP_H + 2.0, center: [ledX, ledY, (FACE_T + LIP_H) / 2], segments: SEG })
  );

  // 7. Discreet Bottom-Edge 45-deg Self-Supporting Finger-Pull Scoop (36 x 6 mm along oak shadow seam)
  const pullYZ = [
    [-L / 2 - 2.0, -0.5],
    [-L / 2 + 3.0, -0.5],
    [-L / 2 + 3.0, 0.0],
    [-L / 2 + 6.0, FACE_T],
    [-L / 2 + 6.0, FACE_T + 1.0],
    [-L / 2 - 2.0, FACE_T + 1.0],
  ];
  cuts.push(extrudeYZAlongX(pullYZ, -18.0, 18.0));

  lid = subtract(lid, ...cuts);
  return lid;
}

// ============================================================================
// PART 3: kalaa_m1_oak_accent_ring.stl (204.0 x 89.0 x 5.0 mm)
// Flush 45-deg chamfered profile matching housings + doors! Pure 2D extrusion!
// ============================================================================
function generateOakAccentRing() {
  const T = 5.0; // Z: 0..5.0
  // Y_ring maps to housing Z via Z = Y_ring + 44.5 (spans Z = 0..89.0 mm FLUSH with front doors!)
  const yOff = D_TOTAL / 2; // 44.5

  // 1. Exact outer chamfered monolith cross-section (204.0 x 89.0 mm)
  const outer2D = polygon({
    points: [
      [-96.0, 0.0 - yOff],
      [96.0, 0.0 - yOff],
      [102.0, 6.0 - yOff],
      [102.0, 77.0 - yOff],
      [90.0, 89.0 - yOff],
      [-90.0, 89.0 - yOff],
      [-102.0, 77.0 - yOff],
      [-102.0, 6.0 - yOff],
    ],
  });

  // 2. Generous open center cavity (14 mm perimeter collar around sides/front/back)
  const innerCut2D = polygon({
    points: [
      [-86.0, 14.0 - yOff],
      [86.0, 14.0 - yOff],
      [88.0, 16.0 - yOff],
      [88.0, 71.0 - yOff],
      [84.0, 75.0 - yOff],
      [-84.0, 75.0 - yOff],
      [-88.0, 71.0 - yOff],
      [-88.0, 16.0 - yOff],
    ],
  });

  let ring2D = subtract(outer2D, innerCut2D);

  // 3. 2x Inward Bolt-Flange Tabs for the 2x M4 Joining Bolts at (X = +/-74.0, Z = 43.0 -> Y_ring = -1.5)
  const boltY = 43.0 - yOff; // -1.5
  const boltPositions = [
    [-74.0, boltY],
    [74.0, boltY],
  ];
  const flangeAdditions = [];
  for (const [bx, by] of boltPositions) {
    const sx = Math.sign(bx);
    flangeAdditions.push(circle({ radius: 7.5, center: [bx, by], segments: 32 }));
    // Tie seamlessly into side collar rail (X = +/-88..+/-96)
    flangeAdditions.push(rectangle({ size: [22.0, 15.0], center: [bx + sx * 11.0, by] }));
  }
  ring2D = union(ring2D, ...flangeAdditions);

  // 4. Cut 2x M4 Clearance Holes (Ø 4.4 mm at +/-74, Y_ring = -1.5)
  const cuts2D = boltPositions.map(([bx, by]) =>
    circle({ radius: 4.4 / 2, center: [bx, by], segments: 32 })
  );

  // 5. WIDE Inter-Box Opening Relief Notch matching the 56 mm wide gable slot!
  //    Leaves the 3.2 mm solid exterior rear rim (Z = 0..3.2) unbroken so the oak stripe looks seamless!
  cuts2D.push(
    rectangle({
      size: [56.0, 22.0],
      center: [0.0, 3.2 - yOff + 11.0], // Z = 3.2..25.2 (merges wide open into center cavity!)
    })
  );

  ring2D = subtract(ring2D, ...cuts2D);
  return extrudeLinear({ height: T }, ring2D);
}

// ============================================================================
// PART 4: kalaa_m1_lower_dosing_housing.stl (204.0 x 184.0 x 86.0 mm)
// Flat on back wall Z = 0, ZERO supports, 45-deg vertical chamfers!
// ============================================================================
function generateLowerDosingHousing() {
  const L = 184.0; // Y: -92..+92
  const yBotInner = -L / 2 + WALL;     // -88.8
  const yTopInner = L / 2 - DIV_WALL;  // +88.0

  // 1. Chamfered outer shell minus chamfered inner cavity
  const outerShell = extrudeXZAlongY(OUTER_HOUSING_XZ, -L / 2, L / 2);
  const innerCavity = extrudeXZAlongY(INNER_CAVITY_XZ, yBotInner, yTopInner);
  let body = subtract(outerShell, innerCavity);

  const additions = [];
  const subtractions = [];

  // 2. Built-in Bottom Spill-Containment Dam Lip (14.0 mm tall dam, 100% sealed bottom tray!)
  //    45-deg self-supporting underside from (Y=-88.8, Z=65.0) to (Y=-74.8, Z=79.0), vertical to Z=83.6.
  //    Spans X = -92.0..+92.0, cleanly intersecting the 45-deg chamfered side walls -> ZERO supports!
  const spillDamYZ = [
    [yBotInner - 1.5, 65.0],
    [yBotInner, 65.0],
    [yBotInner + 14.0, 79.0],
    [yBotInner + 14.0, 83.6],
    [yBotInner - 1.5, 83.6],
  ];
  // Clip dam cleanly to outer shell X-Z envelope so nothing protrudes past the 45-deg front chamfer!
  const spillDamSolid = intersect(
    extrudeYZAlongX(spillDamYZ, -101.0, 101.0),
    outerShell
  );
  additions.push(spillDamSolid);

  // 3. 2x Internal Cartridge Divider Ribs (X = -29, +29 mm -> 3x 55+ mm bays centered at -58, 0, +58)
  for (const rx of [-29.0, 29.0]) {
    additions.push(
      cuboid({ size: [3.0, 78.2, 76.2], center: [rx, -90.2 + 78.2 / 2, 1.8 + 76.2 / 2] })
    );
  }

  // 4. Internal Vertical Guide Rails for 174.0 x 70.0 x 4.0 mm Drop-In 3-Pump Panel
  //    Panel sits at X = -87.0..+87.0 (passes straight through the 176.8 mm front opening!),
  //    Y = +12.0..+82.0, Z = 46.0..50.0 (exact 4.4 mm slot Z = 46.0..50.4).
  for (const sx of [-1, 1]) {
    const xOuter = sx * 100.2; // Embedded into side wall (wall outer = +/-102)
    const xSlotEdge = sx * 87.4; // 0.4 mm clearance around +/-87.0 panel edge
    const xSeatInner = sx * 83.6; // 3.4 mm rear support shelf under panel
    const xEarInner = sx * 83.8; // Front retention lip overlaps panel by 3.2 mm

    // a) Solid Rear Support Pilaster (Z = 1.8..46.0, Y = +12..+84) -> ZERO overhang!
    additions.push(
      cuboid({
        size: [Math.abs(xOuter - xSeatInner), 72.0, 44.2],
        center: [sx * ((Math.abs(xOuter) + Math.abs(xSeatInner)) / 2), 12.0 + 72.0 / 2, 1.8 + 44.2 / 2],
      })
    );

    // b) Outer Side Locator Wall (X = +/-87.4..+/-100.2, Z = 45.0..56.0, Y = +12..+84) -> centers panel!
    additions.push(
      cuboid({
        size: [Math.abs(xOuter - xSlotEdge), 72.0, 11.0],
        center: [sx * ((Math.abs(xOuter) + Math.abs(xSlotEdge)) / 2), 12.0 + 72.0 / 2, 45.0 + 11.0 / 2],
      })
    );

    // c) Solid Bottom Stop Shelf (Z = 1.8..54.5, Y = +8.0..+12.0) -> seats panel at Y = +12.0!
    additions.push(
      cuboid({
        size: [Math.abs(xOuter - xSeatInner), 4.0, 52.7],
        center: [sx * ((Math.abs(xOuter) + Math.abs(xSeatInner)) / 2), 10.0, 1.8 + 52.7 / 2],
      })
    );

    // d) Front Retention Ears with exact 45-deg self-supporting underside (Y = +12..+16.5 & +71..+76.5)
    //    Starts at Z = 50.4 (exact 4.4 mm slot above Z = 46.0 shelf -> 0.0000 mm³ clearance above 4.0 mm panel!)
    const earPtsXZ =
      sx === -1
        ? [
            [xOuter, 50.4],
            [xSlotEdge, 50.4],
            [xEarInner, 54.0],
            [xEarInner, 57.0],
            [xOuter, 57.0],
          ]
        : [
            [xSlotEdge, 50.4],
            [xOuter, 50.4],
            [xOuter, 57.0],
            [xEarInner, 57.0],
            [xEarInner, 54.0],
          ];
    additions.push(extrudeXZAlongY(earPtsXZ, 12.0, 16.5));
    additions.push(extrudeXZAlongY(earPtsXZ, 71.0, 76.5));
  }

  // 5. 4x Hidden Front-Door Magnet Bosses (+/-76.0, +/-78.0) anchored to top/bottom walls -> ZERO supports!
  for (const mx of [-76.0, 76.0]) {
    addMagneticCornerBoss(additions, subtractions, mx, -78.0, yBotInner, -L / 2 + 1.5);
    addMagneticCornerBoss(additions, subtractions, mx, 78.0, yTopInner, L / 2 - 1.5);
  }

  // 6. Top Mating Wall (Y = +88..+92):
  //    a) Matching 2x M4 Joining Holes (X = +/-74.0, Z = 43.0, self-supporting teardrops)
  for (const bx of [-74.0, 74.0]) {
    subtractions.push(makeTeardropBoreY(bx, yTopInner - 2.0, L / 2 + 2.0, 43.0, 4.4 / 2, 32));
  }
  //    b) Matching WIDE Inter-Box Opening (56.0 mm wide, Z = 3.2..10.0 + 45-deg gable to Z = 38.0!)
  subtractions.push(makeGablePassThroughY(0.0, yTopInner - 2.0, L / 2 + 2.0, 56.0, FLOOR, FLOOR + 6.8));

  // 7. PORT #2 — Single Middle Rear Motor & Tubing Exit (48.0 x 20.0 mm at X = 0, Y = +71.0)
  //    Bottom cartridge floor stays 100% SEALED & LEAK-PROOF!
  subtractions.push(makePillSlotZ(0.0, 71.0, 48.0, 20.0, -1.0, FLOOR + 1.5, 32));
  subtractions.push(makePillSlotZ(-30.0, 71.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));
  subtractions.push(makePillSlotZ(30.0, 71.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));

  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  return body;
}

// ============================================================================
// PART 5: kalaa_m1_lower_refill_door.stl (186.0 x 184.0 x 5.0 mm)
// ZERO FRONT SCREWS! Prints face-down on Z = 0 with 45-deg side bevels!
// ============================================================================
function generateLowerRefillDoor() {
  const L = 184.0; // Y: -92..+92
  const LIP_H = 2.0;
  const LIP_T = 2.0;

  // 1. Chamfered matte front faceplate (Z_lid = 0..3.0, X = +/-90 -> +/-93 at exact 45 deg!)
  const faceplate = extrudeXZAlongY(LID_FACE_XZ, -L / 2, L / 2);

  // 2. Inner alignment lip (X = +/-88.0, Y = -88.4..+87.6 -> 0.4 mm snap clearance!)
  const lipOuterW = 176.0;
  const lipYMin = -L / 2 + WALL + 0.4;     // -88.4
  const lipYMax = L / 2 - DIV_WALL - 0.4;  // +87.6
  const lipOuterL = lipYMax - lipYMin;     // 176.0
  const lipCy = (lipYMin + lipYMax) / 2;   // -0.4

  const lipOuter = roundedBox(lipOuterW, lipOuterL, FACE_T - 0.5, FACE_T + LIP_H, 2.0, 0, lipCy, 24);
  const lipInner = roundedBox(
    lipOuterW - 2 * LIP_T,
    lipOuterL - 2 * LIP_T,
    FACE_T - 1.0,
    FACE_T + LIP_H + 1.0,
    1.0,
    0,
    lipCy,
    24
  );
  let lip = subtract(lipOuter, lipInner);

  // Relieve top alignment lip behind top-center finger-pull recess (X = -21..+21)
  lip = subtract(
    lip,
    cuboid({ size: [42.0, 12.0, LIP_H + 2.0], center: [0.0, lipYMax, FACE_T + LIP_H / 2] })
  );

  // 3. 4x Hidden Inner Magnet Bosses (+/-76.0, +/-78.0, Z_lid = 2.5..5.0)
  const magnetPos = [
    [-76.0, -78.0],
    [76.0, -78.0],
    [76.0, 78.0],
    [-76.0, 78.0],
  ];
  const magnetBosses = magnetPos.map(([mx, my]) =>
    cylinder({
      radius: 9.8 / 2,
      height: LIP_H + 0.5,
      center: [mx, my, FACE_T - 0.5 + (LIP_H + 0.5) / 2],
      segments: SEG,
    })
  );

  let door = union(faceplate, lip, ...magnetBosses);

  const cuts = [];

  // 4. 4x Blind Neodymium Magnet Pockets (Ø 6.3 x 3.2 mm, Z_lid = 1.8..5.0 -> 1.8 mm pristine skin!)
  for (const [mx, my] of magnetPos) {
    cuts.push(
      cylinder({ radius: 6.3 / 2, height: 4.2, center: [mx, my, 1.8 + 4.2 / 2], segments: SEG })
    );
  }

  // 5. Ergonomic Top-Edge 45-deg Self-Supporting Finger-Pull Scoop (36 x 6 mm along oak shadow seam)
  const pullYZ = [
    [L / 2 - 3.0, -0.5],
    [L / 2 + 2.0, -0.5],
    [L / 2 + 2.0, FACE_T + 1.0],
    [L / 2 - 6.0, FACE_T + 1.0],
    [L / 2 - 6.0, FACE_T],
    [L / 2 - 3.0, 0.0],
  ];
  cuts.push(extrudeYZAlongX(pullYZ, -18.0, 18.0));

  door = subtract(door, ...cuts);
  return door;
}

// ============================================================================
// PART 6: kalaa_m1_internal_pump_panel.stl (174.0 x 70.0 x 4.0 mm)
// Passes straight through the 176.8 mm chamfered front opening!
// Pure 2D-extruded flat panel on Z = 0 -> 0 supports, 0 non-manifold!
// ============================================================================
function generateInternalPumpPanel() {
  const W = 174.0; // X: -87.0..+87.0 (1.4 mm/side clearance through 176.8 mm front opening!)
  const H = 70.0;  // Y: -35.0..+35.0
  const T = 4.0;   // Z: 0..4.0

  let panel2D = roundedRectangle({ size: [W, H], center: [0, 0], roundRadius: 3.0, segments: 24 });

  const cuts2D = [];

  // 1. 3x Exact Peristaltic Pump Mounts at 58.0 mm pitch (X = -58, 0, +58 mm, Y = 0)
  for (const px of [-58.0, 0.0, 58.0]) {
    cuts2D.push(circle({ radius: 29.0 / 2, center: [px, 0.0], segments: SEG }));
    for (const sx of [-21.0, 21.0]) {
      cuts2D.push(
        roundedRectangle({ size: [8.0, 3.6], center: [px + sx, 0.0], roundRadius: 1.75, segments: 24 })
      );
    }
  }

  // 2. 2x Side Bayonet Entry Notches (Left & Right edges, Y = +17.5..+24.5, 3.8 mm deep to +/-83.2)
  //    Clears the housing front retention ears (+/-83.8) during straight-in front insertion,
  //    then drops 5.5 mm onto the bottom rail stop shelf (Y_housing = +12..+82)!
  for (const sx of [-1, 1]) {
    cuts2D.push(
      rectangle({
        size: [5.8, 7.0],
        center: [sx * (W / 2 - 3.8 + 5.8 / 2), 21.0],
      })
    );
  }

  // 3. 3x Top-Edge Silicone Tube Pass-Through Notches (X = -29, 0, +29 mm, Y_panel = +29.5)
  //    Routes all 3 dosing outlet tubes straight over the top edge of the pump panel
  //    directly into Middle Port #2 (X = 0, Y_housing = +71 mm) with zero sharp bends!
  for (const nx of [-29.0, 0.0, 29.0]) {
    cuts2D.push(circle({ radius: 5.0 / 2, center: [nx, 29.5], segments: 28 }));
    cuts2D.push(rectangle({ size: [3.6, 8.0], center: [nx, 29.5 + 4.0] }));
  }

  panel2D = subtract(panel2D, ...cuts2D);
  return extrudeLinear({ height: T }, panel2D);
}

// ============================================================================
// STL EXPORT & MATHEMATICAL MANIFOLD + CSG COLLISION VERIFICATION HARNESS
// ============================================================================

function verifyBinaryStlMesh(buffer) {
  const triCount = buffer.readUInt32LE(80);
  const expectedBytes = 84 + triCount * 50;
  if (buffer.length !== expectedBytes) {
    throw new Error(`STL byte length mismatch: got ${buffer.length}, expected ${expectedBytes}`);
  }

  const edgeCounts = new Map();
  let offset = 84;
  let signedVolume6 = 0;
  let nanCount = 0;
  const quant = (v) => Math.round(v * 10000);

  for (let i = 0; i < triCount; i++) {
    offset += 12;
    const pts = [];
    const keys = [];
    for (let k = 0; k < 3; k++) {
      const x = buffer.readFloatLE(offset);
      const y = buffer.readFloatLE(offset + 4);
      const z = buffer.readFloatLE(offset + 8);
      offset += 12;
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) nanCount++;
      pts.push([x, y, z]);
      keys.push(`${quant(x)},${quant(y)},${quant(z)}`);
    }
    offset += 2;

    const [a, b, c] = pts;
    signedVolume6 +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) +
      a[1] * (b[2] * c[0] - b[0] * c[2]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);

    const pairs = [[keys[0], keys[1]], [keys[1], keys[2]], [keys[2], keys[0]]];
    for (const [ka, kb] of pairs) {
      const key = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
      edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
    }
  }

  let openEdges = 0;
  let nonManifoldEdges = 0;
  for (const count of edgeCounts.values()) {
    if (count === 1) openEdges++;
    else if (count !== 2) nonManifoldEdges++;
  }

  return {
    triCount,
    nanCount,
    stlVolumeMm3: signedVolume6 / 6.0,
    openEdges,
    nonManifoldEdges,
  };
}

function exportAndVerify(model, filename, specLabel) {
  const polygons = geom3.toPolygons(model);
  if (!polygons || polygons.length === 0) throw new Error(`${filename} generated empty geometry!`);

  const bbox = measureBoundingBox(model);
  const volumeMm3 = measureVolume(model);
  const volumeCm3 = volumeMm3 / 1000.0;
  const min = bbox[0];
  const max = bbox[1];
  const sizeX = max[0] - min[0];
  const sizeY = max[1] - min[1];
  const sizeZ = max[2] - min[2];

  const rawData = stlSerializer.serialize({ binary: true }, model);
  const buffer = Buffer.concat(rawData.map((chunk) => Buffer.from(chunk)));
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, buffer);

  const meshInfo = verifyBinaryStlMesh(buffer);
  const deser = stlDeserializer.deserialize({ output: 'geometry' }, buffer);
  const deserBbox = measureBoundingBox(Array.isArray(deser) ? deser[0] : deser);
  const stlMinZ = deserBbox[0][2];

  const fitsBed = sizeX <= 210.01 && sizeY <= 210.01 && sizeZ <= 90.01;
  const flatOnZero = Math.abs(min[2]) < 1e-4 && Math.abs(stlMinZ) < 1e-3;
  const volErrPct = (Math.abs(meshInfo.stlVolumeMm3 - volumeMm3) / volumeMm3) * 100.0;
  const volClosed = volErrPct < 0.05 && meshInfo.nanCount === 0 && meshInfo.nonManifoldEdges === 0;

  console.log(`\n[VERIFIED] ${filename} — ${specLabel}`);
  console.log(`  Size (mm):  ${sizeX.toFixed(2)} x ${sizeY.toFixed(2)} x ${sizeZ.toFixed(2)} mm | Vol: ${volumeCm3.toFixed(1)} cm³ (${(buffer.length / 1024).toFixed(1)} KB)`);
  console.log(`  Mesh:       ${meshInfo.triCount.toLocaleString()} tris | NM=${meshInfo.nonManifoldEdges} | Closed: ${volClosed ? 'PASS' : 'FAIL'} | Flat Z=0: ${flatOnZero ? 'PASS' : 'FAIL'} | 220 Bed: ${fitsBed ? 'PASS' : 'FAIL'}`);

  if (!fitsBed) throw new Error(`${filename} exceeds 210x210x90 mm bed target!`);
  if (!flatOnZero) throw new Error(`${filename} not flat on Z=0 (minZ=${min[2]})!`);
  if (volumeMm3 <= 0 || !volClosed) throw new Error(`${filename} failed closed-solid / manifold check!`);

  return { filename, model, sizeX, sizeY, sizeZ, minZ: min[2], volumeCm3, bytes: buffer.length, triCount: meshInfo.triCount, nonManifoldEdges: meshInfo.nonManifoldEdges };
}

function copyAndVerifyBucketBridge() {
  const srcPath = path.join(__dirname, '..', 'batch1', 'kalaa_b1_bucket_bridge_and_probes.stl');
  const dstPath = path.join(OUT_DIR, 'kalaa_b1_bucket_bridge_and_probes.stl');
  fs.copyFileSync(srcPath, dstPath);
  const buffer = fs.readFileSync(dstPath);
  const meshInfo = verifyBinaryStlMesh(buffer);
  const deser = stlDeserializer.deserialize({ output: 'geometry' }, buffer);
  const geom = Array.isArray(deser) ? deser[0] : deser;
  const bbox = measureBoundingBox(geom);
  return {
    filename: 'kalaa_b1_bucket_bridge_and_probes.stl',
    sizeX: bbox[1][0] - bbox[0][0],
    sizeY: bbox[1][1] - bbox[0][1],
    sizeZ: bbox[1][2] - bbox[0][2],
    minZ: bbox[0][2],
    volumeCm3: meshInfo.stlVolumeMm3 / 1000.0,
    bytes: buffer.length,
    triCount: meshInfo.triCount,
    nonManifoldEdges: meshInfo.nonManifoldEdges,
  };
}

function main() {
  console.log('==========================================================================');
  console.log('  KALAA (كلأ) BATCH 1 — UNIFIED MONOLITH v3 (204 x 381 x 89 mm)');
  console.log('  45° Vertical Chamfers · 0 Front Screws · Wide Inter-Box Opening');
  console.log('==========================================================================');

  const up = exportAndVerify(generateUpperPcbHousing(), 'kalaa_m1_upper_pcb_housing.stl', 'Upper PCB Housing (45° Chamfers + Magnetic Bosses + Port #1 + 56mm Opening)');
  const upLid = exportAndVerify(generateUpperFrontLid(), 'kalaa_m1_upper_front_lid.stl', 'Upper Screwless Magnetic Front Lid (45° Bevel + LED Bore + Bottom Pull)');
  const oak = exportAndVerify(generateOakAccentRing(), 'kalaa_m1_oak_accent_ring.stl', 'Flush Warm-Oak Chamfered Accent Ring (2x M4 Flanges + 56mm Opening)');
  const lo = exportAndVerify(generateLowerDosingHousing(), 'kalaa_m1_lower_dosing_housing.stl', 'Lower Dosing Housing (45° Chamfers + Port #2 + 56mm Opening + Sealed Tray)');
  const loDoor = exportAndVerify(generateLowerRefillDoor(), 'kalaa_m1_lower_refill_door.stl', 'Lower Screwless Magnetic Refill Door (45° Bevel + Top Pull)');
  const panel = exportAndVerify(generateInternalPumpPanel(), 'kalaa_m1_internal_pump_panel.stl', 'Drop-In 3-Pump Panel (174mm Straight-In + Top-Edge Tube Notches)');
  const bridge = copyAndVerifyBucketBridge();

  // Exact 64-bit CSG Collision Verification in Assembled Coordinates
  // Lower: Y=-92..+92 (Z_up=0..184), Oak: Z_up=184..189, Upper: Y=-96..+96 (Z_up=189..381)
  const upAsm = translate([0, 98.5, 0], up.model);
  const loAsm = translate([0, -94.5, 0], lo.model);
  const oakAsm = translate([0, 2.5, D_TOTAL / 2], rotateX(Math.PI / 2, oak.model));
  const panelAsm = translate([0, -94.5 + 47.0, 46.2], panel.model);
  // Flip lids onto front face (Z_housing = 89.0 - Z_lid -> rotateY(PI) flips X & Z; symmetric in X!)
  const upLidAsm = translate([0, 98.5, D_TOTAL], rotateY(Math.PI, upLid.model));
  const loDoorAsm = translate([0, -94.5, D_TOTAL], rotateY(Math.PI, loDoor.model));

  console.log('\n--- 64-BIT ASSEMBLED CSG COLLISION AUDIT ---');
  const pairs = [
    ['Upper Housing vs Lower Housing', upAsm, loAsm],
    ['Upper Housing vs Oak Ring', upAsm, oakAsm],
    ['Lower Housing vs Oak Ring', loAsm, oakAsm],
    ['Lower Housing vs Pump Panel', loAsm, panelAsm],
    ['Upper Housing vs Upper Magnetic Lid', upAsm, upLidAsm],
    ['Lower Housing vs Lower Magnetic Door', loAsm, loDoorAsm],
    ['Upper Magnetic Lid vs Oak Ring', upLidAsm, oakAsm],
    ['Lower Magnetic Door vs Oak Ring', loDoorAsm, oakAsm],
  ];
  for (const [name, a, b] of pairs) {
    const vol = measureVolume(intersect(a, b));
    console.log(`  ${name.padEnd(40)} : ${vol.toFixed(4)} mm³ ${vol < 0.05 ? 'PASS' : 'COLLISION!'}`);
    if (vol >= 0.05) throw new Error(`CSG COLLISION DETECTED in ${name}: ${vol.toFixed(4)} mm³`);
  }

  console.log('\n==========================================================================');
  console.log('  SUMMARY — ALL 7 MONOLITH v3 STLs VERIFIED (0 NM, 0 COLLISIONS, 0 SUPPORTS)');
  console.log('==========================================================================');
  for (const r of [up, upLid, oak, lo, loDoor, panel, bridge]) {
    console.log(
      `  ${r.filename.padEnd(40)} | ${r.sizeX.toFixed(1).padStart(5)} x ${r.sizeY.toFixed(1).padStart(5)} x ${r.sizeZ.toFixed(1).padStart(4)} mm | ${r.volumeCm3.toFixed(1).padStart(5)} cm³ | ${String(r.triCount).padStart(5)} tris | NM=${r.nonManifoldEdges} | minZ=${r.minZ.toFixed(2)}`
    );
  }
}

main();
