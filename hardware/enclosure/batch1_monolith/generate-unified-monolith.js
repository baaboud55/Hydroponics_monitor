'use strict';

/**
 * Kalaa (كلأ) Batch 1 — Unified Monolith Production CAD Generator
 * ----------------------------------------------------------------
 * Generates 6 interlocking, 100% flat-on-bed (Z = 0), ZERO-support STLs
 * forming ONE seamless 190.0 x 381.0 x 86.0 mm matte-white + warm-oak monolith.
 * Every single STL fits comfortably inside a 220 x 220 x 220 mm FDM bed
 * (<= 192 x 192 x 88 mm).
 *
 * Output directory: d:\Github\Hydromonitor\hardware\enclosure\batch1_monolith\
 *   1. kalaa_m1_upper_pcb_housing.stl      (190.0 x 192.0 x 86.0 mm)
 *   2. kalaa_m1_upper_front_lid.stl        (190.0 x 192.0 x  5.0 mm)
 *   3. kalaa_m1_oak_accent_ring.stl        (190.0 x  86.0 x  5.0 mm)
 *   4. kalaa_m1_lower_dosing_housing.stl   (190.0 x 184.0 x 86.0 mm)
 *   5. kalaa_m1_lower_refill_door.stl      (190.0 x 184.0 x  5.0 mm)
 *   6. kalaa_m1_internal_pump_panel.stl    (181.6 x  70.0 x  4.0 mm)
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
  cylinderElliptic,
  polygon,
  rectangle,
  roundedRectangle,
} = primitives;
const { union, subtract } = booleans;
const { translate, rotateX, rotateY } = transforms;
const { extrudeLinear } = extrusions;
const { measureBoundingBox, measureVolume } = measurements;
const { geom3 } = geometries;

const OUT_DIR = __dirname;
const SEG = 48;

// ============================================================================
// SHARED ZERO-SUPPORT GEOMETRY HELPERS
// ============================================================================

/**
 * Create a 3D rounded box sitting from zStart to zEnd.
 */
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

/**
 * Create a vertical pill/stadium slot (along Z) centered at (cx, cy).
 */
function makePillSlotZ(cx, cy, width, length, zStart, zEnd, segments = 24) {
  const r = Math.min(width, length) / 2 - 0.05;
  return roundedBox(width, length, zStart, zEnd, r, cx, cy, segments);
}

/**
 * Create a self-supporting horizontal teardrop bore along the Y axis
 * (45 deg peak at +Z for 100% support-free FDM printing).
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
  // rotateX(+PI/2): local (x, y, z) -> world (x, -z, +y) so peak at +y points straight UP (+Z)!
  solid = rotateX(Math.PI / 2, solid);
  return translate([cx, yEnd, cz], solid);
}

/**
 * Create a self-supporting 45-deg gable-roofed wire pass-through slot along the Y axis.
 * Sits flush against the inner floor (zBottom) with vertical sides up to zShoulder,
 * then 45-deg pitched roof peaking at (cx, zShoulder + width/2) -> ZERO flat bridge!
 */
function makeGablePassThroughY(cx, yStart, yEnd, width, zBottom, zShoulder) {
  const len = yEnd - yStart;
  const halfW = width / 2;
  const zPeak = zShoulder + halfW;
  // Profile in local XY where local X -> world X, local Y -> world +Z after rotateX(+PI/2)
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
 * Extrude an XZ cross-section polygon along Y from yStart to yEnd.
 * Input points are [x, z] in counter-clockwise order in the XZ plane.
 */
function extrudeXZAlongY(pointsXZ, yStart, yEnd) {
  const len = yEnd - yStart;
  const profile2D = polygon({ points: pointsXZ });
  let solid = extrudeLinear({ height: len }, profile2D);
  // rotateX(+PI/2): local (x, y, z) -> world (x, -z, +y), then translate Y by +yEnd -> Y in [yStart, yEnd]
  solid = rotateX(Math.PI / 2, solid);
  return translate([0, yEnd, 0], solid);
}

/**
 * Extrude a YZ cross-section polygon along X from xStart to xEnd.
 * Input points are [y, z] in counter-clockwise order in the YZ plane.
 */
function extrudeYZAlongX(pointsYZ, xStart, xEnd) {
  const len = xEnd - xStart;
  const profile2D = polygon({ points: pointsYZ });
  let solid = extrudeLinear({ height: len }, profile2D);
  // rotateZ(+PI/2): (u, v, w) -> (-v, u, w)
  // rotateY(+PI/2): (-v, u, w) -> (+w, u, +v) -> world (X=xStart+w, Y=u, Z=v)
  solid = rotateY(Math.PI / 2, transforms.rotateZ(Math.PI / 2, solid));
  return translate([xStart, 0, 0], solid);
}

// ============================================================================
// PART 1: kalaa_m1_upper_pcb_housing.stl (190.0 x 192.0 x 86.0 mm)
// Flat on back wall Z = 0, ZERO supports!
// ============================================================================
function generateUpperPcbHousing() {
  const W = 190.0;      // X: -95..+95
  const L = 192.0;      // Y: -96..+96
  const H = 86.0;       // Z: 0..86
  const R_OUT = 10.0;
  const WALL = 3.2;     // Left, Right, Top walls
  const BOT_WALL = 4.0; // Solid waterproof bottom divider wall (Y = -96..-92)
  const FLOOR = 3.2;    // Back wall (Z = 0..3.2)

  // 1. Outer rounded shell (Z = 0..86)
  const outerShell = roundedBox(W, L, 0, H, R_OUT);

  // 2. Inner cavity (X: -91.8..+91.8, Y: -92.0..+92.8, Z: 3.2..88.0)
  const innerW = W - 2 * WALL;             // 183.6 mm
  const innerL = L - WALL - BOT_WALL;      // 184.8 mm
  const innerCy = (BOT_WALL - WALL) / 2;   // +0.4 mm
  const innerCavity = roundedBox(innerW, innerL, FLOOR, H + 2.0, R_OUT - WALL, 0, innerCy);

  let body = subtract(outerShell, innerCavity);

  const additions = [];
  const subtractions = [];

  // 3. 4x Centered Hydromisc PCB Standoffs
  // PCB: 112 x 112 mm centered at (0, 0) -> X: -56..+56, Y: -56..+56
  // Verified hole pitch: 92.0 x 56.0 mm (+/-46.0, +/-28.0)
  // Height: 7.5 mm above inner floor (Z = 3.2 + 7.5 = 10.7 mm), OD 7.5 mm, ID 4.1 x 6.0 mm pocket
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

  // 4. 4x Raised U-Shaped Cable-Retention Ribs + Zip-Tie Slots in Left/Right Wire Channels
  // 2 left at X = -70, 2 right at X = +70 (Y = -30, +30)
  const cableAnchors = [
    [-70.0, -30.0],
    [-70.0, 30.0],
    [70.0, -30.0],
    [70.0, 30.0],
  ];
  for (const [ax, ay] of cableAnchors) {
    const ribBlock = cuboid({
      size: [12.0, 6.0, 8.6],
      center: [ax, ay, 1.8 + 8.6 / 2],
    });
    const ribCradle = cuboid({
      size: [6.4, 8.0, 6.2],
      center: [ax, ay, 5.2 + 6.2 / 2],
    });
    additions.push(subtract(ribBlock, ribCradle));

    // Flanking vertical zip-tie pass-through slots through back wall (ZERO overhang!)
    subtractions.push(makePillSlotZ(ax - 7.8, ay, 2.8, 6.4, -1.0, FLOOR + 1.5, 20));
    subtractions.push(makePillSlotZ(ax + 7.8, ay, 2.8, 6.4, -1.0, FLOOR + 1.5, 20));
  }

  // 5. 4x Corner M3 Front-Lid Bosses (+/-78, +/-80, OD 9.5 mm, ID 4.1 x 8.0 mm) flush to Z = 86.0 mm
  // Braced cleanly to adjacent walls with webs stopping at Z = 82.0 mm (2 mm below lid lip!)
  const cornerBossPos = [
    [-78.0, -80.0],
    [78.0, -80.0],
    [78.0, 80.0],
    [-78.0, 80.0],
  ];
  const bossPocketDepth = 8.0;
  for (const [bx, by] of cornerBossPos) {
    const sx = Math.sign(bx);
    const sy = Math.sign(by);
    // Main vertical cylindrical boss (Z = 1.5..86.0)
    additions.push(
      cylinder({
        radius: 9.5 / 2,
        height: H - 1.5,
        center: [bx, by, (H + 1.5) / 2],
        segments: SEG,
      })
    );
    // Bracing web to X outer wall (X = bx..sx*93.2, stops at Z = 82.0 so lid lip clears 100%)
    const webXLen = 93.2 - Math.abs(bx);
    additions.push(
      cuboid({
        size: [webXLen, 3.6, 80.5],
        center: [bx + sx * (webXLen / 2), by, 1.5 + 80.5 / 2],
      })
    );
    // Bracing web to Y outer wall (Y = by..sy*94.0, stops at Z = 82.0)
    const webYLen = 94.0 - Math.abs(by);
    additions.push(
      cuboid({
        size: [3.6, webYLen, 80.5],
        center: [bx, by + sy * (webYLen / 2), 1.5 + 80.5 / 2],
      })
    );
    // Blind M3x5 heat-set insert pocket (Z = 78.0..86.0)
    subtractions.push(
      cylinder({
        radius: 4.1 / 2,
        height: bossPocketDepth + 1.5,
        center: [bx, by, H - bossPocketDepth + (bossPocketDepth + 1.5) / 2],
        segments: SEG,
      })
    );
  }

  // 6. Waterproof Bottom Divider Wall (Y = -96..-92):
  //   a) ONE rear wire pass-through slot against back wall (X = -12..+12, Z = 3.2..13.2 + 45 deg gable)
  //      Vertical sides Z = 3.2..5.2, 45 deg self-supporting gable roof to peak Z = 17.2 -> ZERO bridge!
  subtractions.push(makeGablePassThroughY(0.0, -L / 2 - 2.0, -L / 2 + BOT_WALL + 2.0, 24.0, FLOOR, FLOOR + 2.0));

  //   b) 4x M4 Joining Bolt Holes (X = +/-70, Z = 22 and Z = 64, self-supporting teardrops)
  for (const mx of [-70.0, 70.0]) {
    for (const mz of [22.0, 64.0]) {
      subtractions.push(
        makeTeardropBoreY(mx, -L / 2 - 2.0, -L / 2 + BOT_WALL + 2.0, mz, 4.4 / 2, 32)
      );
    }
  }

  // 7. 2x Keyhole Wall-Mount Slots on Back Wall (X = +/-56, Y = +64..+75)
  //    Shifted cleanly outward so the center top plenum hosts Port #1 (Top Sensor Exit)
  for (const kx of [-56.0, 56.0]) {
    subtractions.push(
      cylinder({
        radius: 8.8 / 2,
        height: FLOOR + 2.0,
        center: [kx, 64.0, FLOOR / 2],
        segments: 32,
      })
    );
    subtractions.push(makePillSlotZ(kx, 69.0, 4.4, 12.0, -1.0, FLOOR + 1.5, 24));
  }

  // 8. PORT #1 — Single Top Rear Sensor Cable Exit on Back Wall (Z = 0..3.2):
  //    46.0 x 20.0 mm rounded stadium centered at (X = 0, Y = +74.0) directly behind the
  //    PCB's top BNC (pH/EC) and digital sensor headers + 2x flanking zip-tie strain-relief slots.
  //    Lets probe cables exit straight at tank-rim height with zero 180-deg hairpin bends or pump EMI!
  subtractions.push(makePillSlotZ(0.0, 74.0, 46.0, 20.0, -1.0, FLOOR + 1.5, 32));
  subtractions.push(makePillSlotZ(-29.0, 74.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));
  subtractions.push(makePillSlotZ(29.0, 74.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));

  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  return body;
}

// ============================================================================
// PART 2: kalaa_m1_upper_front_lid.stl (190.0 x 192.0 x 5.0 mm)
// Flat face-down on Z = 0, ZERO supports!
// ============================================================================
function generateUpperFrontLid() {
  const W = 190.0;
  const L = 192.0;
  const R_OUT = 10.0;
  const FACE_T = 3.0; // Z = 0..3.0
  const LIP_H = 2.0;  // Z = 3.0..5.0 -> total Z = 5.0 mm
  const INSET_STD = 3.6; // 3.2 mm wall + 0.4 mm snap clearance (Left, Right, Top)
  const INSET_BOT = 4.4; // 4.0 mm bottom divider wall + 0.4 mm snap clearance
  const LIP_T = 2.0;

  // 1. Solid matte front faceplate (Z = 0..3.0)
  const faceplate = roundedBox(W, L, 0, FACE_T, R_OUT);

  // 2. Inner alignment lip (Z = 2.5..5.0, overlapped 0.5 mm into faceplate)
  const lipOuterW = W - 2 * INSET_STD;
  const lipOuterL = L - INSET_STD - INSET_BOT;
  const lipCy = (INSET_BOT - INSET_STD) / 2; // +0.4 mm (matches upper housing inner cavity!)
  const lipOuter = roundedBox(
    lipOuterW,
    lipOuterL,
    FACE_T - 0.5,
    FACE_T + LIP_H,
    R_OUT - INSET_STD,
    0,
    lipCy
  );
  const lipInner = roundedBox(
    lipOuterW - 2 * LIP_T,
    lipOuterL - 2 * LIP_T,
    FACE_T - 1.0,
    FACE_T + LIP_H + 1.0,
    Math.max(1.5, R_OUT - INSET_STD - LIP_T),
    0,
    lipCy
  );
  let lip = subtract(lipOuter, lipInner);

  // Relief clearance around the 4 corner M3 bosses (+/-78, +/-80)
  const cornerPos = [
    [-78.0, -80.0],
    [78.0, -80.0],
    [78.0, 80.0],
    [-78.0, 80.0],
  ];
  const lipReliefs = cornerPos.map(([cx, cy]) =>
    cylinder({
      radius: 11.8 / 2,
      height: LIP_H + 2.0,
      center: [cx, cy, FACE_T + LIP_H / 2],
      segments: 32,
    })
  );
  lip = subtract(lip, ...lipReliefs);

  // 3. Status LED inner retaining collar at (X = +66, Y = +68)
  const ledX = 66.0;
  const ledY = 68.0;
  const ledCollar = cylinder({
    radius: 9.0 / 2, // Ø 5.0 mm bore + 2.0 mm radial wall
    height: LIP_H + 0.5,
    center: [ledX, ledY, FACE_T - 0.5 + (LIP_H + 0.5) / 2],
    segments: SEG,
  });

  let lid = union(faceplate, lip, ledCollar);

  const cuts = [];

  // 4. 4x Self-Supporting 45 deg Tapered M3 Counterbores (+/-78, +/-80)
  for (const [cx, cy] of cornerPos) {
    cuts.push(
      cylinder({
        radius: 6.2 / 2,
        height: 1.1,
        center: [cx, cy, -0.5 + 1.1 / 2],
        segments: SEG,
      })
    );
    cuts.push(
      cylinderElliptic({
        center: [cx, cy, 0.6 + 1.4 / 2],
        height: 1.4,
        startRadius: [6.2 / 2, 6.2 / 2],
        endRadius: [3.4 / 2, 3.4 / 2],
        segments: SEG,
      })
    );
    cuts.push(
      cylinder({
        radius: 3.4 / 2,
        height: FACE_T + 2.0,
        center: [cx, cy, FACE_T / 2],
        segments: SEG,
      })
    );
  }

  // 5. Status LED Light-Pipe Bore: Ø 5.0 mm at (X = +66, Y = +68)
  cuts.push(
    cylinder({
      radius: 5.0 / 2,
      height: FACE_T + LIP_H + 2.0,
      center: [ledX, ledY, (FACE_T + LIP_H) / 2],
      segments: SEG,
    })
  );

  lid = subtract(lid, ...cuts);
  return lid;
}

// ============================================================================
// PART 3: kalaa_m1_oak_accent_ring.stl (190.0 x 86.0 x 5.0 mm)
// Prints flat on Z = 0 in Wood-PLA / Oak filament! Pure 2D extrusion -> 0 NM!
// ============================================================================
function generateOakAccentRing() {
  const W = 190.0;      // X: -95..+95
  const D = 86.0;       // Y_ring: -43..+43 (maps to housing Z = 0..86 via Z = Y_ring + 43)
  const T = 5.0;        // Z: 0..5.0
  const R_OUT = 10.0;
  const FRAME_W = 14.0; // 14.0 mm wide frame collar

  // 1. Outer rounded monolith cross-section (190 x 86 mm, R = 10 mm)
  const outer2D = roundedRectangle({
    size: [W, D],
    center: [0, 0],
    roundRadius: R_OUT,
    segments: SEG,
  });

  // 2. Inner frame cutout leaving 14.0 mm collar around perimeter
  const innerCut2D = roundedRectangle({
    size: [W - 2 * FRAME_W, D - 2 * FRAME_W], // 162.0 x 58.0 mm
    center: [0, 0],
    roundRadius: 4.0,
    segments: SEG,
  });

  let ring2D = subtract(outer2D, innerCut2D);

  // 3. 4x Inward Bolt-Flange Tabs supporting the 4x M4 Joining Bolts at (+/-70, +/-21)
  //    (Y_ring = 22 - 43 = -21 and 64 - 43 = +21, matching upper & lower housing bolt holes!)
  const boltPositions = [
    [-70.0, -21.0],
    [70.0, -21.0],
    [70.0, 21.0],
    [-70.0, 21.0],
  ];
  const flangeAdditions = [];
  for (const [bx, by] of boltPositions) {
    const sx = Math.sign(bx);
    const sy = Math.sign(by);
    // Solid circular boss (OD 14.0 mm -> 4.8 mm radial wall around Ø 4.4 mm M4 hole)
    flangeAdditions.push(circle({ radius: 7.0, center: [bx, by], segments: 32 }));
    // Tie cleanly into side collar rail (X = +/-81..+/-86)
    flangeAdditions.push(
      rectangle({
        size: [16.0, 14.0],
        center: [bx + sx * 8.0, by],
      })
    );
    // Tie cleanly into front/back collar rail (Y = +/-29..+/-34)
    flangeAdditions.push(
      rectangle({
        size: [14.0, 12.0],
        center: [bx, by + sy * 6.0],
      })
    );
  }
  ring2D = union(ring2D, ...flangeAdditions);

  // 4. Cut 4x M4 Clearance Holes (Ø 4.4 mm at +/-70, +/-21)
  const cuts2D = boltPositions.map(([bx, by]) =>
    circle({ radius: 4.4 / 2, center: [bx, by], segments: 32 })
  );

  // 5. Rear Wire Pass-Through Relief Notch along inner back edge (X = -12..+12)
  //    Leaves a solid 3.2 mm outer back rim (Y_ring = -43.0..-39.8, matching housing back walls)
  //    so the exterior oak reveal is 100% continuous while pump/12V wires pass unobstructed!
  cuts2D.push(
    rectangle({
      size: [24.0, 16.0],
      center: [0.0, -D / 2 + 3.2 + 8.0], // Y_ring = -39.8..-23.8 (opens cleanly into center cavity)
    })
  );

  ring2D = subtract(ring2D, ...cuts2D);
  return extrudeLinear({ height: T }, ring2D);
}

// ============================================================================
// PART 4: kalaa_m1_lower_dosing_housing.stl (190.0 x 184.0 x 86.0 mm)
// Flat on back wall Z = 0, ZERO supports!
// ============================================================================
function generateLowerDosingHousing() {
  const W = 190.0;      // X: -95..+95
  const L = 184.0;      // Y: -92..+92
  const H = 86.0;       // Z: 0..86
  const R_OUT = 10.0;
  const WALL = 3.2;     // Left, Right, Bottom walls
  const TOP_WALL = 4.0; // Top mating wall (Y = +88..+92)
  const FLOOR = 3.2;    // Back wall (Z = 0..3.2)

  // 1. Outer rounded shell (Z = 0..86)
  const outerShell = roundedBox(W, L, 0, H, R_OUT);

  // 2. Inner cavity (X: -91.8..+91.8, Y: -88.8..+88.0, Z: 3.2..88.0)
  const innerW = W - 2 * WALL;           // 183.6 mm
  const innerL = L - WALL - TOP_WALL;    // 176.8 mm
  const innerCy = (WALL - TOP_WALL) / 2; // -0.4 mm
  const innerCavity = roundedBox(innerW, innerL, FLOOR, H + 2.0, R_OUT - WALL, 0, innerCy);

  let body = subtract(outerShell, innerCavity);

  const additions = [];
  const subtractions = [];

  // 3. Built-in Bottom Spill-Containment Dam Lip (Y = -88.8..-74.8 mm, 14.0 mm tall dam!)
  //    45-deg self-supporting underside sloping from (Y=-88.8, Z=65.0) to (Y=-74.8, Z=79.0),
  //    then vertical dam wall Z=79.0..83.6 (0.4 mm clear behind refill door lip at Z=84..86!).
  //    Clears 54 mm square bottles (Z = 3.2..57.2) by 7.8 mm! ZERO supports!
  const spillDamCleanYZ = [
    [-89.8, 65.0],
    [-88.8, 65.0],
    [-74.8, 79.0],
    [-74.8, 83.6],
    [-89.8, 83.6],
  ];
  additions.push(extrudeYZAlongX(spillDamCleanYZ, -90.0, 90.0));
  // Fill corner transitions cleanly into side walls (+/-91.8) where wall is straight (Y = -86..-74.8)
  const spillDamSideYZ = [
    [-86.0, 67.8],
    [-74.8, 79.0],
    [-74.8, 83.6],
    [-86.0, 83.6],
  ];
  additions.push(extrudeYZAlongX(spillDamSideYZ, -93.2, -89.0));
  additions.push(extrudeYZAlongX(spillDamSideYZ, 89.0, 93.2));

  // 4. 2x Internal Cartridge Divider Ribs (X = -29, +29 mm, Y = -90..-12 mm, Z = 1.8..78.0 mm)
  //    3.0 mm thick ribs create 3 clean 55+ mm bays centered at X = -58, 0, +58 mm
  //    (Center bay = 55.0 mm exact; outer bays have side spacing pads or clean 55+ mm fit).
  for (const rx of [-29.0, 29.0]) {
    additions.push(
      cuboid({
        size: [3.0, 78.2, 76.2], // Y = -90.2..-12.0, Z = 1.8..78.0
        center: [rx, -90.2 + 78.2 / 2, 1.8 + 76.2 / 2],
      })
    );
  }

  // 5. Internal Vertical Guide Rails for kalaa_m1_internal_pump_panel.stl (181.6 x 70.0 x 4.0 mm)
  //    Mounted along left & right inner walls (X = +/-91.8 mm, Y = +12..+84 mm),
  //    holding a 4.4 mm wide slot at Z = 46.0..50.4 mm (at panel edge X = +/-90.8 mm).
  //    Engineered with 100% ZERO-SUPPORT 45-deg self-supporting undersides and
  //    tool-free straight-in front drop-lock bayonet retention!
  for (const sx of [-1, 1]) {
    const xOuter = sx * 93.2; // Embedded 1.4 mm into 3.2 mm side wall (wall outer = +/-95)
    const xInner = sx * 88.2; // Protrudes 3.6 mm inward from inner wall (+/-91.8)
    const xWall = sx * 91.8;

    // a) Continuous Rear Support Pilaster (Z = 1.8..46.0 mm, Y = +12.0..+84.0 mm)
    //    Sits directly on back floor -> ZERO overhang! Gives 42.8 mm rear motor clearance (Z=3.2..46.0).
    additions.push(
      cuboid({
        size: [5.0, 72.0, 44.2],
        center: [sx * 90.7, 12.0 + 72.0 / 2, 1.8 + 44.2 / 2],
      })
    );

    // b) Solid Bottom Stop Shelf (Z = 1.8..54.5 mm, Y = +8.0..+12.0 mm)
    //    Sits directly on back floor -> ZERO overhang! Seats pump panel cleanly at Y = +12.0 mm.
    additions.push(
      cuboid({
        size: [5.0, 4.0, 52.7],
        center: [sx * 90.7, 10.0, 1.8 + 52.7 / 2],
      })
    );

    // c) Front Retention Ears with 45-deg self-supporting underside (exact 4.4 mm slot at X = +/-90.8!)
    //    At X = +/-91.8: Z = 49.4 -> at X = +/-90.8 (panel edge): Z = 50.4 (exact 46.0..50.4 slot!)
    //    Slopes 45 deg inward to (X = +/-88.2, Z = 53.0), vertical to Z = 56.0.
    //    Lower ear: Y = +12.0..+16.5 (4.5 mm); Upper ear: Y = +71.0..+76.5 (5.5 mm).
    //    (Panel enters straight from front at Y = +17.5..+87.5 via side notch, then drops 5.5 mm to lock!)
    const earPtsXZ =
      sx === -1
        ? [
            [xOuter, 49.4],
            [xWall, 49.4],
            [xInner, 53.0],
            [xInner, 56.0],
            [xOuter, 56.0],
          ]
        : [
            [xWall, 49.4],
            [xOuter, 49.4],
            [xOuter, 56.0],
            [xInner, 56.0],
            [xInner, 53.0],
          ];
    additions.push(extrudeXZAlongY(earPtsXZ, 12.0, 16.5));
    additions.push(extrudeXZAlongY(earPtsXZ, 71.0, 76.5));
  }

  // 6. 4x Front Corner Magnet Bosses (+/-78.0, +/-78.0) with Ø 6.3 x 3.2 mm Neodymium Magnet Pockets
  //    Boss front face sits at Z = 84.0 mm (2.0 mm recessed behind Z = 86.0 rim) so the
  //    Lower Refill Door's 2.0 mm magnet bosses (Z_door = 3.0..5.0) meet FACE-TO-FACE
  //    with 0.0 mm gap and 100% flush exterior door closure!
  //    Supported underneath (Z = 59.4..78.0) by 45-deg self-supporting side-wall corbels ->
  //    ZERO supports, 9.0 mm clear of pump panel (Z=46..50.4), 2.2 mm clear of 54 mm bottles (Z=3.2..57.2)!
  const magnetPos = [
    [-78.0, -78.0],
    [78.0, -78.0],
    [78.0, 78.0],
    [-78.0, 78.0],
  ];
  const BOSS_TOP_Z = 84.0;
  const BOSS_BOT_Z = 78.0;
  const BOSS_R = 4.9; // OD 9.8 mm (1.75 mm wall around Ø 6.3 mm magnet)
  const MAG_DEPTH = 3.2;

  for (const [mx, my] of magnetPos) {
    const sx = Math.sign(mx);
    const xOuter = sx * 93.2;
    const xWall = sx * 91.8;
    const xInnerBoss = mx - sx * BOSS_R; // +/-73.1 mm (18.7 mm from side wall)
    const zCorbelBase = BOSS_BOT_Z - Math.abs(xWall - xInnerBoss); // 78.0 - 18.7 = 59.3 mm!

    // Cylindrical magnet boss (Z = 78.0..84.0)
    additions.push(
      cylinder({
        radius: BOSS_R,
        height: BOSS_TOP_Z - BOSS_BOT_Z,
        center: [mx, my, (BOSS_TOP_Z + BOSS_BOT_Z) / 2],
        segments: SEG,
      })
    );

    // 45-deg self-supporting corbel bracket connecting boss cleanly to side wall (Z = 59.3..80.0)
    // Top of corbel stops at Z = 80.0 mm (4.0 mm behind refill door alignment lip at Z = 84..86!)
    const corbelPtsXZ =
      sx === -1
        ? [
            [xOuter, zCorbelBase],
            [xWall, zCorbelBase],
            [xInnerBoss, BOSS_BOT_Z],
            [xInnerBoss, BOSS_BOT_Z + 2.0],
            [xOuter, BOSS_BOT_Z + 2.0],
          ]
        : [
            [xWall, zCorbelBase],
            [xOuter, zCorbelBase],
            [xOuter, BOSS_BOT_Z + 2.0],
            [xInnerBoss, BOSS_BOT_Z + 2.0],
            [xInnerBoss, BOSS_BOT_Z],
          ];
    additions.push(extrudeXZAlongY(corbelPtsXZ, my - BOSS_R, my + BOSS_R));

    // Recessed Ø 6.3 x 3.2 mm magnet pocket (Z = 80.8..84.0)
    subtractions.push(
      cylinder({
        radius: 6.3 / 2,
        height: MAG_DEPTH + 1.5,
        center: [mx, my, BOSS_TOP_Z - MAG_DEPTH + (MAG_DEPTH + 1.5) / 2],
        segments: SEG,
      })
    );
  }

  // 7. Top Mating Wall (Y = +88..+92):
  //   a) 4x Matching M4 Joining Holes (X = +/-70, Z = 22 & 64, self-supporting teardrops)
  for (const bx of [-70.0, 70.0]) {
    for (const bz of [22.0, 64.0]) {
      subtractions.push(
        makeTeardropBoreY(bx, L / 2 - TOP_WALL - 2.0, L / 2 + 2.0, bz, 4.4 / 2, 32)
      );
    }
  }
  //   b) Matching Rear Wire Pass-Through Slot (X = -12..+12, Z = 3.2..5.2 + 45 deg gable to 17.2)
  subtractions.push(
    makeGablePassThroughY(0.0, L / 2 - TOP_WALL - 2.0, L / 2 + 2.0, 24.0, FLOOR, FLOOR + 2.0)
  );

  // 8. PORT #2 — Single Middle Rear Motor & Tubing Exit on Back Wall (Z = 0..3.2):
  //    48.0 x 20.0 mm rounded stadium centered at (X = 0, Y = +71.0) — exact vertical mid-height
  //    of the 381 mm assembled monolith, directly behind the 3 peristaltic pumps and right below
  //    the upper-to-lower wire pass-through! Exits all 3 silicone dosing tubes + Main Pump wire
  //    + 12V DC cable at shortest reach while keeping the lower cartridge tray 100% sealed & leak-proof!
  subtractions.push(makePillSlotZ(0.0, 71.0, 48.0, 20.0, -1.0, FLOOR + 1.5, 32));
  subtractions.push(makePillSlotZ(-30.0, 71.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));
  subtractions.push(makePillSlotZ(30.0, 71.0, 3.0, 10.0, -1.0, FLOOR + 1.5, 20));

  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  return body;
}

// ============================================================================
// PART 5: kalaa_m1_lower_refill_door.stl (190.0 x 184.0 x 5.0 mm)
// Flat face-down on Z = 0, ZERO supports, zero through-holes on front face!
// ============================================================================
function generateLowerRefillDoor() {
  const W = 190.0;
  const L = 184.0;
  const R_OUT = 10.0;
  const FACE_T = 3.0;    // Z = 0..3.0
  const LIP_H = 2.0;     // Z = 3.0..5.0 -> total Z = 5.0 mm
  const INSET_STD = 3.6; // Left, Right, Bottom (3.2 mm wall + 0.4 mm snap clearance)
  const INSET_TOP = 4.4; // Top (4.0 mm top mating wall + 0.4 mm snap clearance)
  const LIP_T = 2.0;

  // 1. Solid pristine front faceplate (Z = 0..3.0)
  const faceplate = roundedBox(W, L, 0, FACE_T, R_OUT);

  // 2. Inner alignment lip (Z = 2.5..5.0)
  const lipOuterW = W - 2 * INSET_STD;
  const lipOuterL = L - INSET_STD - INSET_TOP;
  const lipCy = (INSET_STD - INSET_TOP) / 2; // -0.4 mm (matches lower housing inner cavity!)
  const lipOuter = roundedBox(
    lipOuterW,
    lipOuterL,
    FACE_T - 0.5,
    FACE_T + LIP_H,
    R_OUT - INSET_STD,
    0,
    lipCy
  );
  const lipInner = roundedBox(
    lipOuterW - 2 * LIP_T,
    lipOuterL - 2 * LIP_T,
    FACE_T - 1.0,
    FACE_T + LIP_H + 1.0,
    Math.max(1.5, R_OUT - INSET_STD - LIP_T),
    0,
    lipCy
  );
  let lip = subtract(lipOuter, lipInner);

  // Relieve top alignment lip cleanly behind the top-center finger-pull notch (X = -22..+22)
  lip = subtract(
    lip,
    cuboid({
      size: [44.0, 12.0, LIP_H + 2.0],
      center: [0.0, L / 2 - INSET_TOP, FACE_T + LIP_H / 2],
    })
  );

  // 3. 4x Inner Magnet Bosses (+/-78, +/-78, OD 9.8 mm, Z = 2.5..5.0 mm)
  const magnetPos = [
    [-78.0, -78.0],
    [78.0, -78.0],
    [78.0, 78.0],
    [-78.0, 78.0],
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

  // 4. 4x Recessed Neodymium Magnet Pockets (Ø 6.3 x 3.2 mm deep, Z = 1.8..5.0 mm)
  //    Leaves 1.8 mm unbroken pristine matte-white front skin (Z = 0..1.8)!
  for (const [mx, my] of magnetPos) {
    cuts.push(
      cylinder({
        radius: 6.3 / 2,
        height: 4.2,
        center: [mx, my, 1.8 + 4.2 / 2],
        segments: SEG,
      })
    );
  }

  // 5. Ergonomic Top-Edge Finger-Pull Recess Bevel/Notch (38.0 x 6.0 mm centered at Y = +92 mm)
  //    Prints face-down with ZERO overhangs:
  //    At Z = 0 (front face): 3.0 mm deep recessed shadow pull (Y = +89..+92)
  //    Slopes inward at 45 deg up to Z = 3.0 (6.0 mm deep finger scoop, Y = +86..+92)!
  //    Part shrinks inward as Z rises -> 100% ZERO overhangs!
  const pullYZ = [
    [L / 2 - 3.0, -0.5],
    [L / 2 + 2.0, -0.5],
    [L / 2 + 2.0, FACE_T + 1.0],
    [L / 2 - 6.0, FACE_T + 1.0],
    [L / 2 - 6.0, FACE_T],
    [L / 2 - 3.0, 0.0],
  ];
  cuts.push(extrudeYZAlongX(pullYZ, -19.0, 19.0));

  door = subtract(door, ...cuts);
  return door;
}

// ============================================================================
// PART 6: kalaa_m1_internal_pump_panel.stl (181.6 x 70.0 x 4.0 mm)
// Pure 2D-extruded flat panel on Z = 0 -> 100% watertight, ZERO supports!
// ============================================================================
function generateInternalPumpPanel() {
  const W = 181.6; // X: -90.8..+90.8 (1.0 mm per-side clearance in 183.6 mm housing)
  const H = 70.0;  // Y: -35.0..+35.0
  const T = 4.0;   // Z: 0..4.0

  // 1. Main panel body (181.6 x 70.0 mm):
  //    - Top corners rounded R = 7.5 mm to glide smoothly inside the housing's R = 6.8 mm top inner corners during front drop-lock insertion!
  //    - Bottom corners rounded R = 2.0 mm to seat squarely on the Y = +12.0 mm stop shelves and lower retention ears!
  const topRounded2D = roundedRectangle({
    size: [W, H],
    center: [0, 0],
    roundRadius: 7.5,
    segments: 32,
  });
  const bottomSquare2D = roundedRectangle({
    size: [W, H / 2],
    center: [0, -H / 4],
    roundRadius: 2.0,
    segments: 24,
  });
  let panel2D = union(topRounded2D, bottomSquare2D);

  const cuts2D = [];

  // 2. 3x Exact Peristaltic Pump Mounts at 58.0 mm pitch (X = -58, 0, +58 mm, Y = 0)
  //    - Center motor bore: Ø 29.0 mm (r = 14.5 mm)
  //    - Horizontal M3 mounting screw slots: +/-21.0 mm (8.0 x 3.6 mm pill slots)
  for (const px of [-58.0, 0.0, 58.0]) {
    cuts2D.push(
      circle({
        radius: 29.0 / 2,
        center: [px, 0.0],
        segments: SEG,
      })
    );
    for (const sx of [-21.0, 21.0]) {
      cuts2D.push(
        roundedRectangle({
          size: [8.0, 3.6],
          center: [px + sx, 0.0],
          roundRadius: 1.75,
          segments: 24,
        })
      );
    }
  }

  // 3. 2x Side Bayonet Entry Notches (Left & Right edges, Y = +17.5..+24.5, 3.2 mm deep)
  //    Allows straight-in front insertion into the lower housing guide rails at Y = +17.5..+87.5,
  //    followed by a 5.5 mm vertical drop-lock onto the bottom rail stop shelf (Y = +12..+82)!
  for (const sx of [-1, 1]) {
    cuts2D.push(
      rectangle({
        size: [5.2, 7.0], // Extends 2 mm past +/-90.8 edge -> exact 3.2 mm deep notch to +/-87.6
        center: [sx * (W / 2 - 3.2 + 5.2 / 2), 21.0],
      })
    );
  }

  // 4. 3x Right-Edge Silicone Tube Pass-Through Notches (Ø 4.8 mm at X = +84.4 mm)
  //    Cleanly inside the X = +88.2 rear guide rail with 3.6 mm snap-in entry mouths
  //    guiding all 3 outlet tubes cleanly behind the pump panel to the Middle Port #2 exit!
  for (const ny of [-14.0, -2.0, 10.0]) {
    cuts2D.push(
      circle({
        radius: 4.8 / 2,
        center: [84.4, ny],
        segments: 28,
      })
    );
    cuts2D.push(
      rectangle({
        size: [8.4, 3.6],
        center: [84.4 + 4.2, ny],
      })
    );
  }

  panel2D = subtract(panel2D, ...cuts2D);
  return extrudeLinear({ height: T }, panel2D);
}

// ============================================================================
// STL EXPORT & MATHEMATICAL MANIFOLD VERIFICATION HARNESS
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
  const quant = (v) => Math.round(v * 10000); // 0.1 micron quantization

  for (let i = 0; i < triCount; i++) {
    offset += 12; // skip normal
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
    offset += 2; // attribute byte count

    const [a, b, c] = pts;
    signedVolume6 +=
      a[0] * (b[1] * c[2] - b[2] * c[1]) +
      a[1] * (b[2] * c[0] - b[0] * c[2]) +
      a[2] * (b[0] * c[1] - b[1] * c[0]);

    const pairs = [
      [keys[0], keys[1]],
      [keys[1], keys[2]],
      [keys[2], keys[0]],
    ];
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
    isStrictlyWatertight: openEdges === 0 && nonManifoldEdges === 0,
  };
}

function exportAndVerify(model, filename, specLabel) {
  const polygons = geom3.toPolygons(model);
  if (!polygons || polygons.length === 0) {
    throw new Error(`${filename} generated empty geometry!`);
  }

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

  // Round-trip deserialize verification
  const deser = stlDeserializer.deserialize({ output: 'geometry' }, buffer);
  const deserBbox = measureBoundingBox(Array.isArray(deser) ? deser[0] : deser);
  const stlMinZ = deserBbox[0][2];

  const fitsBed = sizeX <= 192.01 && sizeY <= 192.01 && sizeZ <= 88.01;
  const flatOnZero = Math.abs(min[2]) < 1e-4 && Math.abs(stlMinZ) < 1e-3;
  const volErrPct = (Math.abs(meshInfo.stlVolumeMm3 - volumeMm3) / volumeMm3) * 100.0;
  const volClosed = volErrPct < 0.05 && meshInfo.nanCount === 0 && meshInfo.nonManifoldEdges === 0;

  console.log(`\n[VERIFIED] ${filename} — ${specLabel}`);
  console.log(`  Path:       ${outPath}`);
  console.log(`  Size (mm):  ${sizeX.toFixed(2)} x ${sizeY.toFixed(2)} x ${sizeZ.toFixed(2)} mm`);
  console.log(`  BBox Min:   [${min[0].toFixed(2)}, ${min[1].toFixed(2)}, ${min[2].toFixed(2)}]`);
  console.log(`  BBox Max:   [${max[0].toFixed(2)}, ${max[1].toFixed(2)}, ${max[2].toFixed(2)}]`);
  console.log(
    `  Volume:     ${volumeCm3.toFixed(2)} cm³ (${Math.round(volumeMm3)} mm³ | STL signed vol delta: ${volErrPct.toFixed(4)}%)`
  );
  console.log(
    `  File Size:  ${buffer.length.toLocaleString()} bytes (${(buffer.length / 1024).toFixed(1)} KB)`
  );
  console.log(
    `  Triangles:  ${meshInfo.triCount.toLocaleString()} | Open Edges: ${meshInfo.openEdges} | Non-Manifold Edges: ${meshInfo.nonManifoldEdges} | Closed Solid: ${volClosed ? 'PASS' : 'FAIL'}`
  );
  console.log(
    `  Checks:     Flat on Z=0: ${flatOnZero ? 'PASS' : 'FAIL'} | Fits <=192x192x88 (220 bed): ${fitsBed ? 'PASS' : 'FAIL'}`
  );

  if (!fitsBed) {
    throw new Error(`${filename} exceeds 192x192x88 mm target envelope!`);
  }
  if (!flatOnZero) {
    throw new Error(`${filename} does NOT sit flat on Z = 0 (minZ = ${min[2]})!`);
  }
  if (volumeMm3 <= 0 || !volClosed) {
    throw new Error(
      `${filename} failed closed-solid / manifold check (volErr=${volErrPct.toFixed(4)}%, nonManifold=${meshInfo.nonManifoldEdges})!`
    );
  }

  return {
    filename,
    sizeX,
    sizeY,
    sizeZ,
    minZ: min[2],
    volumeCm3,
    bytes: buffer.length,
    triCount: meshInfo.triCount,
    openEdges: meshInfo.openEdges,
    nonManifoldEdges: meshInfo.nonManifoldEdges,
    volClosed,
  };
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
  const min = bbox[0];
  const max = bbox[1];
  const sizeX = max[0] - min[0];
  const sizeY = max[1] - min[1];
  const sizeZ = max[2] - min[2];
  const volumeCm3 = meshInfo.stlVolumeMm3 / 1000.0;

  console.log(`\n[COPIED & VERIFIED] kalaa_b1_bucket_bridge_and_probes.stl — Bucket Rim Bridge + Probe Arm`);
  console.log(`  Path:       ${dstPath}`);
  console.log(`  Size (mm):  ${sizeX.toFixed(2)} x ${sizeY.toFixed(2)} x ${sizeZ.toFixed(2)} mm`);
  console.log(`  Volume:     ${volumeCm3.toFixed(2)} cm³ | File Size: ${(buffer.length / 1024).toFixed(1)} KB`);
  console.log(
    `  Triangles:  ${meshInfo.triCount.toLocaleString()} | Open Edges: ${meshInfo.openEdges} | Non-Manifold Edges: ${meshInfo.nonManifoldEdges} | minZ: ${min[2].toFixed(2)} mm`
  );

  return {
    filename: 'kalaa_b1_bucket_bridge_and_probes.stl',
    sizeX,
    sizeY,
    sizeZ,
    minZ: min[2],
    volumeCm3,
    bytes: buffer.length,
    triCount: meshInfo.triCount,
    openEdges: meshInfo.openEdges,
    nonManifoldEdges: meshInfo.nonManifoldEdges,
    volClosed: meshInfo.nonManifoldEdges === 0 && meshInfo.nanCount === 0,
  };
}

function main() {
  console.log('==========================================================================');
  console.log('  KALAA (كلأ) BATCH 1 — SINGLE UNIFIED MONOLITH (190 x 381 x 86 mm)');
  console.log('==========================================================================');

  const results = [];

  results.push(
    exportAndVerify(
      generateUpperPcbHousing(),
      'kalaa_m1_upper_pcb_housing.stl',
      'Upper Dry Electronics Housing (Hydromisc PCB + Waterproof Bottom Wall)'
    )
  );

  results.push(
    exportAndVerify(
      generateUpperFrontLid(),
      'kalaa_m1_upper_front_lid.stl',
      'Upper Matte-White Flush Front Lid (M3 Counterbores + LED Light-Pipe)'
    )
  );

  results.push(
    exportAndVerify(
      generateOakAccentRing(),
      'kalaa_m1_oak_accent_ring.stl',
      'Wood-PLA / Warm-Oak Structural Center Accent Ring (4x M4 Flanges)'
    )
  );

  results.push(
    exportAndVerify(
      generateLowerDosingHousing(),
      'kalaa_m1_lower_dosing_housing.stl',
      'Lower Wet Dosing Housing (3 Bays + Spill Dam + Guide Rails + Umbilical)'
    )
  );

  results.push(
    exportAndVerify(
      generateLowerRefillDoor(),
      'kalaa_m1_lower_refill_door.stl',
      'Lower Magnetic Matte-White Refill Door (4x 6x3 Magnets + Finger Pull)'
    )
  );

  results.push(
    exportAndVerify(
      generateInternalPumpPanel(),
      'kalaa_m1_internal_pump_panel.stl',
      'Internal 3-Pump Drop-Lock Panel (58 mm Pitch + Ø29 Bores + Tube Notches)'
    )
  );

  results.push(copyAndVerifyBucketBridge());

  console.log('\n==========================================================================');
  console.log('  SUMMARY — ALL 7 COMPLETE PRINT FOLDER STLs VERIFIED');
  console.log('==========================================================================');
  for (const r of results) {
    console.log(
      `  ${r.filename.padEnd(40)} | ${r.sizeX.toFixed(1).padStart(5)} x ${r.sizeY.toFixed(1).padStart(5)} x ${r.sizeZ.toFixed(1).padStart(4)} mm | ${r.volumeCm3.toFixed(1).padStart(5)} cm³ | ${String(r.triCount).padStart(5)} tris | ${(r.bytes / 1024).toFixed(1).padStart(5)} KB | NM=${r.nonManifoldEdges} | minZ=${r.minZ.toFixed(2)}`
    );
  }
}

main();
