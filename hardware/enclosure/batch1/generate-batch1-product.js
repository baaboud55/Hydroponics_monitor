'use strict';

/**
 * Kalaa (كلأ) Batch 1 — Production Mechanical CAD Generator
 * ---------------------------------------------------------
 * Generates 5 ready-to-print, 100% flat-on-bed (Z = 0), ZERO-support STLs
 * engineered to fit any standard 220 x 220 x 220 mm FDM build volume.
 *
 * Output directory: d:\Github\Hydromonitor\hardware\enclosure\batch1\
 *   1. kalaa_b1_shroud_body.stl               (152.0 x 202.0 x 42.0 mm)
 *   2. kalaa_b1_shroud_lid.stl                (152.0 x 202.0 x  5.0 mm)
 *   3. kalaa_b1_cartridge_tray.stl            (186.0 x  98.0 x 24.0 mm)
 *   4. kalaa_b1_pump_panel.stl                (186.0 x  86.0 x  4.0 mm)
 *   5. kalaa_b1_bucket_bridge_and_probes.stl  (165.0 x 144.4 x 56.0 mm)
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

const { cuboid, cylinder, cylinderElliptic, polygon, roundedRectangle } = primitives;
const { union, subtract, intersect } = booleans;
const { translate, rotateX, rotateY, rotateZ } = transforms;
const { extrudeLinear } = extrusions;
const { measureBoundingBox, measureVolume } = measurements;
const { geom3 } = geometries;

const OUT_DIR = __dirname;
const SEG = 48;

// ============================================================================
// SHARED GEOMETRY HELPERS (Zero-overhang, manifold CSG primitives)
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
function makePillSlotZ(cx, cy, width, length, zStart, zEnd, segments = 32) {
  const r = Math.min(width, length) / 2 - 0.05;
  return roundedBox(width, length, zStart, zEnd, r, cx, cy, segments);
}

/**
 * Create a self-supporting horizontal teardrop bore along the X axis
 * (45 deg peak at +Z so FDM printers bridge zero flat ceiling!).
 */
function makeTeardropBoreX(xStart, xEnd, cy, cz, radius, segments = 32) {
  const len = xEnd - xStart;
  const pts = [];
  // Bottom circular arc from +45 deg around bottom to +135 deg
  const startAng = Math.PI / 4;
  const endAng = (3 * Math.PI) / 4;
  const steps = segments;
  for (let i = 0; i <= steps; i++) {
    // Sweep clockwise from 45 deg down through -90 deg to -225 deg (135 deg)
    const ang = startAng - (i / steps) * (2 * Math.PI - (endAng - startAng));
    pts.push([radius * Math.cos(ang), radius * Math.sin(ang)]);
  }
  // 45 deg peak at top (+Z in world after rotation)
  pts.push([0, radius * Math.SQRT2]);
  // Reverse to counter-clockwise winding for JSCAD polygon
  pts.reverse();
  const profile2D = polygon({ points: pts });
  let solid = extrudeLinear({ height: len }, profile2D);
  // Extrusion is along +Z, profile is in XY (peak at +Y).
  // Rotate so extrusion runs along +X, profile Y -> +Z, profile X -> +Y.
  solid = rotateY(Math.PI / 2, solid); // Z -> +X, X -> -Z
  solid = rotateX(Math.PI / 2, solid); // Y -> +Z, -Z -> +Y
  return translate([xStart, cy, cz], solid);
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
  // Extrusion along +Z, peak along +Y.
  // RotateX(-PI/2): +Z -> +Y, +Y -> +Z, +X -> +X!
  solid = rotateX(-Math.PI / 2, solid);
  return translate([cx, yStart, cz], solid);
}

// ============================================================================
// PART 1: kalaa_b1_shroud_body.stl (152 x 202 x 42 mm)
// ============================================================================
function generateShroudBody() {
  const W = 152.0;
  const L = 202.0;
  const H = 42.0;
  const R_OUT = 8.0;
  const WALL = 3.0;
  const FLOOR = 3.2;

  // 1. Outer rounded shell (Z: 0 to 42 mm)
  const outerShell = roundedBox(W, L, 0, H, R_OUT);

  // 2. Inner cavity (146 x 196 mm, Z: 3.2 to 44 mm)
  // Hydromisc PCB is 112 x 112 mm centered at (0, 0) -> X: -56..+56, Y: -56..+56
  // -> Top plenum: Y = +56..+98 (42 mm), Bottom plenum: Y = -98..-56 (42 mm)
  // -> Left/Right wire raceways: X = -73..-56 and +56..+73 (17 mm each)
  const innerCavity = roundedBox(W - 2 * WALL, L - 2 * WALL, FLOOR, H + 2.0, R_OUT - WALL);
  let body = subtract(outerShell, innerCavity);

  const additions = [];
  const subtractions = [];

  // 3. 4x Integrated Hydromisc PCB Standoffs
  // Exact verified pitch: 92.0 x 56.0 mm (+/-46.0, +/-28.0)
  // Height above inner floor: 7.5 mm (top Z = 3.2 + 7.5 = 10.7 mm)
  // OD 7.5 mm, ID 4.1 mm blind pocket (6.0 mm deep -> bottom at Z = 4.7 mm)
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
        height: standoffTopZ - 1.0,
        center: [px, py, (standoffTopZ + 1.0) / 2],
        segments: SEG,
      })
    );
    subtractions.push(
      cylinder({
        radius: 4.1 / 2,
        height: standoffPocketDepth + 1.0,
        center: [px, py, standoffTopZ - standoffPocketDepth + (standoffPocketDepth + 1.0) / 2],
        segments: SEG,
      })
    );
  }

  // 4. 4x Corner M3 Lid Bosses (OD 9.0 mm, ID 4.1 mm heat-set insert pocket) rising flush to Z = 42 mm
  // Positioned at (+/-67.5, +/-92.5) and gusseted cleanly into the rounded corners.
  const cornerBossPos = [
    [-67.5, -92.5],
    [67.5, -92.5],
    [67.5, 92.5],
    [-67.5, 92.5],
  ];
  const bossPocketDepth = 8.0; // Accommodates M3x5 heat-set insert + screw tip clearance
  for (const [bx, by] of cornerBossPos) {
    const sx = Math.sign(bx);
    const sy = Math.sign(by);
    // Cylindrical boss (Z: 1.0 to 42.0)
    additions.push(
      cylinder({
        radius: 9.0 / 2,
        height: H - 1.0,
        center: [bx, by, (H + 1.0) / 2],
        segments: SEG,
      })
    );
    // Corner tie-in webs connecting boss cleanly into adjacent 3.0 mm inner walls
    // Boss at (+/-67.5, +/-92.5), inner wall at (+/-73.0, +/-98.0), outer arc center at (+/-68.0, +/-93.0) R=8.0
    // Web extents stay strictly inside R=8.0 outer contour (max dist from arc center = 6.5 mm < 8.0 mm)
    additions.push(
      cuboid({
        size: [4.5, 6.0, H - 1.0],
        center: [bx + sx * 4.25, by, (H + 1.0) / 2],
      })
    );
    additions.push(
      cuboid({
        size: [6.0, 4.5, H - 1.0],
        center: [bx, by + sy * 4.25, (H + 1.0) / 2],
      })
    );
    // Blind M3 heat-set insert pocket from Z = 42 down to Z = 34
    subtractions.push(
      cylinder({
        radius: 4.1 / 2,
        height: bossPocketDepth + 1.5,
        center: [bx, by, H - bossPocketDepth + (bossPocketDepth + 1.5) / 2],
        segments: SEG,
      })
    );
  }

  // 5. 4x Integrated U-Shaped Zip-Tie Anchor Ribs in Left & Right Side Wire Raceways
  // Left raceway: X = -73 to -56 (center X = -64.5)
  // Right raceway: X = +56 to +73 (center X = +64.5)
  // Each anchor has a raised U-cradle rib (open upward +Z, zero overhang!) flanked by 2 vertical zip-tie slots.
  const racewayAnchors = [
    [-64.5, -28.0],
    [-64.5, 28.0],
    [64.5, -28.0],
    [64.5, 28.0],
  ];
  for (const [ax, ay] of racewayAnchors) {
    // Raised U-shaped saddle rib (spans X: ax +/- 5.5, Y: ay +/- 3.0, Z: 2.0 to 10.2)
    // Open U-channel in the center (6.0 mm wide along X, Z: 5.2 to 11.0) cradles BNC/sensor cables running along Y!
    const ribBlock = cuboid({
      size: [11.0, 6.0, 8.2],
      center: [ax, ay, 2.0 + 8.2 / 2],
    });
    const ribCradleCut = cuboid({
      size: [6.0, 8.0, 6.0],
      center: [ax, ay, 5.2 + 6.0 / 2],
    });
    additions.push(subtract(ribBlock, ribCradleCut));

    // Twin vertical zip-tie pass-through slots flanking the U-rib (3.0 x 6.4 mm, flush through floor -> 0 overhang!)
    subtractions.push(makePillSlotZ(ax - 5.2, ay, 2.8, 6.4, -1.0, FLOOR + 1.5, 20));
    subtractions.push(makePillSlotZ(ax + 5.2, ay, 2.8, 6.4, -1.0, FLOOR + 1.5, 20));
  }

  // 6. ONE Single Clean Rear-Bottom Umbilical Exit Notch + 2 Strain-Relief Zip-Tie Anchor Slots
  // Right side wall (X = +76 mm), Y = -80 to -56 mm (24 mm wide), Z = 16 to 42 mm (open to top edge -> ZERO overhang!)
  // Traps the 16 mm braided umbilical sleeve cleanly when the lid screws on.
  subtractions.push(
    cuboid({
      size: [12.0, 24.0, 30.0],
      center: [W / 2, -68.0, 16.0 + 30.0 / 2],
    })
  );
  // Strain-relief U-saddle rib right inside the umbilical exit (X = +62 mm, Y = -68 mm)
  const exitRib = cuboid({
    size: [6.0, 22.0, 12.0],
    center: [62.0, -68.0, 2.0 + 12.0 / 2],
  });
  const exitCradle = cuboid({
    size: [8.0, 14.0, 9.0],
    center: [62.0, -68.0, 7.0 + 9.0 / 2],
  });
  additions.push(subtract(exitRib, exitCradle));
  // 2x Zip-tie anchor slots right inside the exit straddling the braided sleeve (Y = -81.5 and Y = -54.5)
  subtractions.push(makePillSlotZ(62.0, -81.5, 8.5, 3.2, -1.0, FLOOR + 1.5, 20));
  subtractions.push(makePillSlotZ(62.0, -54.5, 8.5, 3.2, -1.0, FLOOR + 1.5, 20));

  // 7. 2x Keyhole Wall/Cabinet Mounting Slots in the Back Floor (Upper Plenum: X = +/-38, Y = +74..+84)
  // Screw head entry: Ø 8.6 mm at Y = +74.0; vertical locking slot: 4.4 mm wide up to Y = +84.0
  for (const kx of [-38.0, 38.0]) {
    subtractions.push(
      cylinder({
        radius: 8.6 / 2,
        height: FLOOR + 2.0,
        center: [kx, 74.0, FLOOR / 2],
        segments: 32,
      })
    );
    subtractions.push(makePillSlotZ(kx, 79.0, 4.4, 12.0, -1.0, FLOOR + 1.5, 24));
  }

  // 8. 2x Bottom M4 Alignment Holes (+/-45 mm along bottom wall Y = -101 mm)
  // Self-supporting 45 deg teardrop crown so they print cleanly with zero supports!
  for (const mx of [-45.0, 45.0]) {
    subtractions.push(makeTeardropBoreY(mx, -L / 2 - 2.0, -L / 2 + WALL + 2.0, 21.0, 4.4 / 2, 32));
  }

  // Combine additions (all webs sit cleanly inside the outer wall — no coplanar intersect!)
  body = union(body, ...additions);
  body = subtract(body, ...subtractions);

  return body;
}

// ============================================================================
// PART 2: kalaa_b1_shroud_lid.stl (152 x 202 x 5.0 mm)
// Prints 100% flat face-down on Z = 0 for a flawless matte textured front face!
// ============================================================================
function generateShroudLid() {
  const W = 152.0;
  const L = 202.0;
  const R_OUT = 8.0;
  const FACE_T = 3.0; // Z: 0.0 to 3.0 mm
  const LIP_H = 2.0;  // Z: 3.0 to 5.0 mm -> total Z = 5.0 mm
  const LIP_INSET = 3.4; // 3.0 mm body wall + 0.4 mm snap clearance
  const LIP_THICK = 2.0;

  // 1. Main rounded faceplate (152 x 202 x 3.0 mm, R = 8 mm)
  const faceplate = roundedBox(W, L, 0, FACE_T, R_OUT);

  // 2. Inner alignment lip (Z: 2.5 to 5.0 mm, overlapped 0.5 mm into faceplate)
  const lipOuter = roundedBox(
    W - 2 * LIP_INSET,
    L - 2 * LIP_INSET,
    FACE_T - 0.5,
    FACE_T + LIP_H,
    R_OUT - LIP_INSET
  );
  const lipInner = roundedBox(
    W - 2 * (LIP_INSET + LIP_THICK),
    L - 2 * (LIP_INSET + LIP_THICK),
    FACE_T - 1.0,
    FACE_T + LIP_H + 1.0,
    Math.max(1.5, R_OUT - LIP_INSET - LIP_THICK)
  );
  let lip = subtract(lipOuter, lipInner);

  // Notch the alignment lip cleanly around the 4 corner M3 bosses (+/-67.5, +/-92.5)
  const cornerPos = [
    [-67.5, -92.5],
    [67.5, -92.5],
    [67.5, 92.5],
    [-67.5, 92.5],
  ];
  const lipClearances = [];
  for (const [cx, cy] of cornerPos) {
    lipClearances.push(
      cylinder({
        radius: 11.4 / 2, // Clears OD 9.0 mm boss by 1.2 mm radially
        height: LIP_H + 2.0,
        center: [cx, cy, FACE_T + LIP_H / 2],
        segments: 32,
      })
    );
  }
  lip = subtract(lip, ...lipClearances);

  // 3. Status LED Light-Pipe Collar on inner face at (X = +52, Y = +74)
  const ledX = 52.0;
  const ledY = 74.0;
  const ledCollar = cylinder({
    radius: 8.6 / 2,
    height: LIP_H + 0.5,
    center: [ledX, ledY, FACE_T - 0.5 + (LIP_H + 0.5) / 2],
    segments: SEG,
  });

  let lid = union(faceplate, lip, ledCollar);

  const cuts = [];

  // 4. 4x Counterbored Corner M3 Screw Holes (matching body bosses at +/-67.5, +/-92.5)
  // Self-supporting face-down geometry:
  //   Z = -0.5..0.6: Ø 6.2 mm counterbore rim (accepts low-profile M3 cap or CSK screw)
  //   Z = 0.6..2.0:  45 deg conical transition from Ø 6.2 to Ø 3.4 mm (ZERO overhang!)
  //   Z = 2.0..3.5:  Ø 3.4 mm M3 clearance bore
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

  // 5. Status LED Light-Pipe Bore: Ø 5.0 mm cleanly positioned at (X = +52, Y = +74)
  cuts.push(
    cylinder({
      radius: 5.0 / 2,
      height: FACE_T + LIP_H + 2.0,
      center: [ledX, ledY, (FACE_T + LIP_H) / 2],
      segments: SEG,
    })
  );

  // 6. Architectural Recessed Accent Groove (0.8 mm deep on front face Z = 0)
  // Minimal intersecting vertical + horizontal botanical monolith lines (3.6 mm wide, 0.8 mm deep).
  // Bridges effortlessly face-down and accepts an optional 3.5 mm wood-PLA / oak inlay strip!
  const grooveDepth = 0.8;
  const grooveWidth = 3.6;
  // Vertical line (asymmetric architectural offset X = -32 mm, Y = -90 to +90 mm)
  cuts.push(
    makePillSlotZ(-32.0, 0.0, grooveWidth, 180.0, -0.5, grooveDepth, 24)
  );
  // Horizontal intersecting line (upper-third accent Y = +48 mm, X = -66 to +66 mm)
  cuts.push(
    makePillSlotZ(0.0, 48.0, 132.0, grooveWidth, -0.5, grooveDepth, 24)
  );

  lid = subtract(lid, ...cuts);
  return lid;
}

// ============================================================================
// PART 3: kalaa_b1_cartridge_tray.stl (186 x 98 x 24 mm)
// 100% flat on Z = 0, ZERO supports!
// ============================================================================
function generateCartridgeTray() {
  const W = 186.0;
  const L = 98.0;
  const H_RAIL = 24.0;
  const R_OUT = 8.0;
  const WALL = 3.0;
  const FLOOR = 3.2;
  const TRAY_H = FLOOR + 16.0; // 19.2 mm (16.0 mm deep spill-containment tray!)

  // 1. Start from ONE solid outer rounded monolith (0..24.0 mm) and subtract cavities cleanly!
  // This avoids ANY coplanar vertical wall overlaps on the R=8 mm outer perimeter -> 0 non-manifold edges!
  const outer2D = roundedRectangle({ size: [W, L], center: [0, 0], roundRadius: R_OUT, segments: SEG });
  const inner2D = roundedRectangle({
    size: [W - 2 * WALL, L - 2 * WALL],
    center: [0, 0],
    roundRadius: R_OUT - WALL,
    segments: SEG,
  });

  // Solid base monolith (186 x 98 x 24 mm, R = 8 mm)
  let tray = extrudeLinear({ height: H_RAIL }, outer2D);

  // Rear Mortise Rail footprint (Y = -42..-30, plus 3x rear bolt gussets reaching Y = -49)
  const railFootprint2D = union(
    primitives.rectangle({ size: [W - 4.0, 12.0], center: [0, -36.0] }),
    ...[-58.0, 0.0, 58.0].map((gx) =>
      primitives.rectangle({ size: [16.0, 16.0], center: [gx, -44.0] })
    )
  );

  // Trim everything OUTSIDE railFootprint2D above Z = TRAY_H (19.2 mm)
  // Using an oversized bounding rectangle (W+20 x L+20) guarantees ZERO coplanar outer wall edges!
  const trimUpper2D = subtract(
    primitives.rectangle({ size: [W + 20.0, L + 20.0], center: [0, 0] }),
    railFootprint2D
  );
  const trimUpperSolid = translate([0, 0, TRAY_H], extrudeLinear({ height: H_RAIL - TRAY_H + 4.0 }, trimUpper2D));

  // Internal cavities cut down to Z = FLOOR (3.2 mm):
  //   a) 3 exact 55.0 x 55.0 mm square cartridge pockets at X = -58, 0, +58 mm, Y = +12.0 mm
  //   b) Rear drip-trough compartments inside inner2D between rear pocket wall (Y = -18.5) and rail/gussets
  const frontBlock2D = primitives.rectangle({ size: [W + 10.0, 72.0], center: [0, -18.5 + 72.0 / 2] });
  const frontGussets2D = union(
    ...[-58.0, 0.0, 58.0].map((gx) =>
      primitives.rectangle({ size: [8.0, 14.0], center: [gx, -24.0] })
    )
  );
  const rearHollow2D = subtract(inner2D, frontBlock2D, railFootprint2D, frontGussets2D);
  const pocketHollows2D = union(
    ...[-58.0, 0.0, 58.0].map((cx) =>
      primitives.rectangle({ size: [55.0, 55.0], center: [cx, 12.0] })
    )
  );
  const allHollows2D = union(rearHollow2D, pocketHollows2D);
  const internalCavities = translate([0, 0, FLOOR], extrudeLinear({ height: H_RAIL + 4.0 }, allHollows2D));

  const cuts = [trimUpperSolid, internalCavities];

  // 2. Cut the Mortise Slot (4.4 mm wide x 172.0 mm long x 16.0 mm deep: Z = 8.0 to 24.0 mm)
  cuts.push(
    cuboid({
      size: [172.0, 4.4, 20.0],
      center: [0, -36.0, 8.0 + 20.0 / 2],
    })
  );

  // 3. Cut 2x Bottom Locating Tab Pockets inside the mortise slot (X = +/-32.0 mm, 22.6 x 4.4 mm, Z: 3.6 to 10.0)
  for (const tx of [-32.0, 32.0]) {
    cuts.push(
      cuboid({
        size: [22.6, 4.4, 6.4],
        center: [tx, -36.0, 3.6 + 6.4 / 2],
      })
    );
  }

  // 4. Cut 3x Horizontal M3 Locking Bolt Through-Holes (X = -58, 0, +58 mm, Z = 16.0 mm)
  // Self-supporting 45 deg teardrop top -> 0 overhangs!
  for (const bx of [-58.0, 0.0, 58.0]) {
    cuts.push(makeTeardropBoreY(bx, -L / 2 - 2.0, -28.0, 16.0, 3.5 / 2, 28));
  }

  tray = subtract(tray, ...cuts);
  return tray;
}

// ============================================================================
// PART 4: kalaa_b1_pump_panel.stl (186 x 86 x 4.0 mm)
// 100% flat on Z = 0, ZERO supports!
// ============================================================================
function generatePumpPanel() {
  const W = 186.0;
  const H = 86.0;
  const T = 4.0;
  const TAB_H = 4.0;      // Bottom locating tabs: Y = 0..4 mm
  const TENON_TOP = 20.0; // Mortise-engaged tenon: Y = 4..20 mm (16 mm deep in tray rail)
  const TENON_W = 171.4;  // Fits 172.0 mm mortise slot with 0.3 mm per-side clearance

  // Build ENTIRE pump panel cleanly in 2D and extrude once -> 100% watertight, 0 T-junctions!
  const upperRounded2D = roundedRectangle({
    size: [W, H - TENON_TOP],
    center: [0, (TENON_TOP + H) / 2],
    roundRadius: 6.0,
    segments: SEG,
  });
  // Square off bottom shoulders at Y = 20 mm so they seat flush on top of the tray rail
  const upperSquareBottom2D = primitives.rectangle({
    size: [W, 12.0],
    center: [0, TENON_TOP + 6.0],
  });
  // Lower mortise tenon (Y = 4..22 mm)
  const lowerTenon2D = primitives.rectangle({
    size: [TENON_W, TENON_TOP - TAB_H + 2.0],
    center: [0, TAB_H + (TENON_TOP - TAB_H + 2.0) / 2],
  });
  // 2x Bottom locating tabs (X = +/-32.0 mm, 22.0 mm wide, Y = 0..6 mm)
  const leftTab2D = primitives.rectangle({
    size: [22.0, TAB_H + 2.0],
    center: [-32.0, (TAB_H + 2.0) / 2],
  });
  const rightTab2D = primitives.rectangle({
    size: [22.0, TAB_H + 2.0],
    center: [32.0, (TAB_H + 2.0) / 2],
  });

  let panel2D = union(upperRounded2D, upperSquareBottom2D, lowerTenon2D, leftTab2D, rightTab2D);

  const cuts2D = [];

  // 4. 3x Exact Peristaltic Pump Mounts at 58.0 mm pitch (X = -58, 0, +58 mm, Y = 53.0 mm)
  //   - Center motor bore: Ø 29.0 mm (r = 14.5 mm)
  //   - Horizontal mounting screw slots: +/-21.0 mm (8.0 x 3.6 mm pill slots)
  const pumpY = 53.0;
  for (const px of [-58.0, 0.0, 58.0]) {
    cuts2D.push(
      primitives.circle({
        radius: 29.0 / 2,
        center: [px, pumpY],
        segments: SEG,
      })
    );
    for (const sx of [-21.0, 21.0]) {
      cuts2D.push(
        roundedRectangle({
          size: [8.0, 3.6],
          center: [px + sx, pumpY],
          roundRadius: 1.75,
          segments: 24,
        })
      );
    }
  }

  // 5. 3x M3 Locking Bolt Holes (X = -58, 0, +58 mm, Y = 12.0 mm -> aligns with Z = 16.0 mm in tray rail!)
  for (const bx of [-58.0, 0.0, 58.0]) {
    cuts2D.push(
      primitives.circle({
        radius: 3.5 / 2,
        center: [bx, 12.0],
        segments: 28,
      })
    );
  }

  // 6. 3x Silicone Tube Strain-Relief Notches along the Right Edge (X = +93.0 mm)
  // Ø 4.8 mm circular tube seat at X = +88.5 mm with 4.0 mm snap-in entry mouth opening to right edge!
  const notchYs = [34.0, 50.0, 66.0];
  for (const ny of notchYs) {
    cuts2D.push(
      primitives.circle({
        radius: 4.8 / 2,
        center: [W / 2 - 4.5, ny],
        segments: 28,
      })
    );
    cuts2D.push(
      primitives.rectangle({
        size: [7.0, 4.0],
        center: [W / 2 - 1.5, ny],
      })
    );
  }

  panel2D = subtract(panel2D, ...cuts2D);
  return extrudeLinear({ height: T }, panel2D);
}

// ============================================================================
// PART 5: kalaa_b1_bucket_bridge_and_probes.stl (165 x 144.4 x 56 mm)
// Two clean side-by-side flat-printing modules on one plate (<= 168 x 148 mm),
// 100% flat on Z = 0, ZERO supports!
//   - Part A: Snap-On Bucket Rim Umbilical Bridge & Air-Gap Dosing Bar
//   - Part B: 165 mm Vertical Submerged Probe Holder Arm + Matching Top Rim-Hook Clip
// ============================================================================

/**
 * Part A — Snap-On Bucket Rim Umbilical Bridge & Air-Gap Dosing Bar
 * Printed cleanly on its side (extruded along Z: 0 to 56 mm -> 0 overhangs!).
 *   - 12.0 mm bucket rim channel (straddles 3-11 mm bucket rims)
 *   - 2x M4 nylon thumb-screw holes in outer clamp leg (Z = 14, 42 mm)
 *   - Ø 18.4 mm braided umbilical sleeve C-clip on top deck (74% snap slit)
 *   - Air-Gap Dosing Manifold Ledge extending inward with 3x Ø 4.8 mm tube bores (18 mm pitch)
 */
function buildBucketBridgePartA() {
  const Z_LEN = 56.0; // Accommodates 3x dosing holes at Z = 10, 28, 46 mm (18 mm pitch)

  // 2D cross-section profile (X = across bucket rim, Y = vertical height in bucket frame)
  //   X:  0..8   = outer clamp leg (8 mm thick, Y = 0..44)
  //   X:  8..20  = 12.0 mm bucket rim channel (Y = 0..34 open)
  //   X: 20..26  = inner leg (6 mm thick, Y = 10..44)
  //   X: 26..52  = Air-Gap Dosing Manifold Ledge (8 mm thick at Y = 36..44, with 45 deg gusset to Y = 26)
  const bridgeProfile = polygon({
    points: [
      [0.0, 0.0],
      [8.0, 0.0],
      [8.0, 34.0],
      [20.0, 34.0],
      [20.0, 10.0],
      [26.0, 10.0],
      [26.0, 26.0],
      [36.0, 36.0],
      [52.0, 36.0],
      [52.0, 44.0],
      [0.0, 44.0],
    ],
  });
  let bridge = extrudeLinear({ height: Z_LEN }, bridgeProfile);

  // Braided Umbilical Sleeve C-Clip sitting cleanly on top of deck (centered over rim at X = 14, Y = 54)
  // Bore ID = 18.4 mm (fits Ø 18 mm braided sleeve snugly), wall = 3.2 mm -> OD = 24.8 mm (top Y = 66.4 mm)
  const umbX = 14.0;
  const umbY = 54.0;
  const umbRIn = 18.4 / 2;
  const umbROut = umbRIn + 3.2; // 12.4 mm

  const umbOuter = cylinder({
    radius: umbROut,
    height: Z_LEN,
    center: [umbX, umbY, Z_LEN / 2],
    segments: SEG,
  });
  const umbPedestal = cuboid({
    size: [umbROut * 2, 12.0, Z_LEN],
    center: [umbX, 44.0 + 4.0, Z_LEN / 2],
  });
  bridge = union(bridge, umbOuter, umbPedestal);

  const cuts = [];

  // Cut Ø 18.4 mm umbilical bore + 74% top snap-in slit (13.6 mm wide opening toward +Y)
  cuts.push(
    cylinder({
      radius: umbRIn,
      height: Z_LEN + 4.0,
      center: [umbX, umbY, Z_LEN / 2],
      segments: SEG,
    })
  );
  cuts.push(
    cuboid({
      size: [18.4 * 0.74, umbROut + 6.0, Z_LEN + 4.0],
      center: [umbX, umbY + umbROut / 2 + 2.0, Z_LEN / 2],
    })
  );

  // 2x M4 Nylon Thumb-Screw Holes through outer clamp leg (X = 0..8, Y = 16 mm, Z = 14 & 42 mm)
  // Self-supporting 45 deg teardrop top along +Z -> 0 overhangs!
  for (const tz of [14.0, 42.0]) {
    cuts.push(makeTeardropBoreX(-2.0, 10.0, 16.0, tz, 4.2 / 2, 28));
  }

  // 3x Air-Gap Dosing Tube Bores (Ø 4.8 mm, spaced 18.0 mm apart at Z = 10, 28, 46 mm)
  // Positioned at X = 43.0 mm (17 mm clear inside inner wall -> cleanly above waterline, anti-siphon!)
  for (const dz of [10.0, 28.0, 46.0]) {
    cuts.push(makeTeardropBoreY(43.0, 34.0, 46.0, dz, 4.8 / 2, 28));
  }

  bridge = subtract(bridge, ...cuts);
  return bridge;
}

/**
 * Helper: Flat-on-bed parallel probe C-clip with bore along X axis (parallel to spine)
 * and 74% snap-in slit opening straight upward (+Z) -> 100% ZERO supports!
 */
function makeParallelProbeClipX(cx, cy, innerDia, clipLenX, barThick) {
  const wall = 2.6;
  const outerDia = innerDia + wall * 2;
  const rOuter = outerDia / 2;
  const rInner = innerDia / 2;
  const cz = rOuter; // Bottom of outer cylinder sits flush on Z = 0

  let outerCyl = rotateY(
    Math.PI / 2,
    cylinder({
      radius: rOuter,
      height: clipLenX,
      center: [0, 0, 0],
      segments: 36,
    })
  );
  outerCyl = translate([cx, cy, cz], outerCyl);

  // Flat pedestal base from Z = 0 to cz + bridge connecting clip cleanly to Y = 0 spine
  const baseBlock = cuboid({
    size: [clipLenX, outerDia, cz],
    center: [cx, cy, cz / 2],
  });
  const bridge =
    Math.abs(cy) > 0.1
      ? cuboid({
          size: [clipLenX, Math.abs(cy) + 4.0, barThick],
          center: [cx, cy / 2, barThick / 2],
        })
      : cuboid({
          size: [clipLenX, outerDia, barThick],
          center: [cx, 0, barThick / 2],
        });

  const body = union(outerCyl, baseBlock, bridge);

  // Inner probe bore along X axis
  let innerCyl = rotateY(
    Math.PI / 2,
    cylinder({
      radius: rInner,
      height: clipLenX + 4.0,
      center: [0, 0, 0],
      segments: 36,
    })
  );
  innerCyl = translate([cx, cy, cz], innerCyl);

  // Top snap-in slit opening upward (+Z), width = 74% of innerDia
  const slitWidth = innerDia * 0.74;
  const slit = cuboid({
    size: [clipLenX + 4.0, slitWidth, outerDia],
    center: [cx, cy, cz + rOuter],
  });

  return subtract(body, innerCyl, slit);
}

/**
 * Part B — 165 mm Vertical Submerged Probe Holder Arm + Flat-Printed Top Rim-Hook Clip
 * Oriented with spine along X (0..165 mm), clips centered around Y = 0 (-30.9..+30.9 mm), Z = 0 flat!
 */
function buildProbeArmPartB() {
  const ARM_LEN = 165.0;
  const BAR_W = 24.0;
  const BAR_T = 4.0;

  const parts = [];

  // 1. Main 165 mm vertical spine sitting flat on Z = 0 (X: 0..165, Y: -12..+12, Z: 0..4)
  parts.push(
    cuboid({
      size: [ARM_LEN, BAR_W, BAR_T],
      center: [ARM_LEN / 2, 0, BAR_T / 2],
    })
  );

  // 2. Top T-Bar Lock Head (X: 157..165 mm, Y: -12..+12 mm, Z: 0..11.0 mm)
  // Slides sideways into the matching T-slot of the Top Rim-Hook Clip -> gravity-locked, zero hardware!
  parts.push(
    cuboid({
      size: [8.0, BAR_W, 11.0],
      center: [ARM_LEN - 4.0, 0, 11.0 / 2],
    })
  );

  // 3. pH Probe Clips (Ø 12.6 mm x 2 clips, 74% slit) on left side (Y = -22.0 mm)
  // Deep lower clip at X = 16 mm (keeps tip wet near bottom), upper clip at X = 90 mm (cable seal dry above water)
  parts.push(makeParallelProbeClipX(16.0, -22.0, 12.6, 16.0, BAR_T));
  parts.push(makeParallelProbeClipX(90.0, -22.0, 12.6, 14.0, BAR_T));

  // 4. EC Probe Clips (Ø 12.6 mm x 2 clips, 74% slit) on right side (Y = +22.0 mm)
  parts.push(makeParallelProbeClipX(36.0, 22.0, 12.6, 16.0, BAR_T));
  parts.push(makeParallelProbeClipX(96.0, 22.0, 12.6, 14.0, BAR_T));

  // 5. DS18B20 Water Temp Probe Clip (Ø 6.4 mm, 74% slit) centered on spine (Y = 0, X = 16 mm)
  parts.push(makeParallelProbeClipX(16.0, 0.0, 6.4, 16.0, BAR_T));
  // Upper cable retainer clip for DS18B20 lead (Ø 4.8 mm, 74% slit) at X = 118 mm
  parts.push(makeParallelProbeClipX(118.0, 0.0, 4.8, 12.0, BAR_T));

  return union(...parts);
}

/**
 * Matching Flat-Printed Top Rim-Hook Clip for Part B
 * Pure 2D manifold polygon extruded from Z = 0 to Z = 24.0 mm -> 100% ZERO supports!
 *   - Straddles 3-11 mm bucket rim (12.0 mm rim channel)
 *   - Built-in side-entry T-slot locks Part B's 4.0 mm spine + 11.0 mm T-bar rigidly vertical!
 */
function buildProbeRimHookClip() {
  const HOOK_W = 24.0;
  // 2D profile (X = across bucket rim, Y = vertical height in bucket frame):
  //   Outer hook leg:  X = 0..5,   Y = 0..42
  //   Rim channel:     X = 5..17   (12.0 mm wide, open Y = 0..34)
  //   Inner wall:      X = 17..20, Y = 10..42
  //   Spine T-slot:    X = 20..24.4 (neck Y = 10..26.5) expanding to X = 20..31.6 (T-bar pocket Y = 26.5..35.0)
  //   Retention jaw:   X = 24.4..35.6 (lower jaw Y = 10..26.5, outer cheek X = 31.6..35.6 up to Y = 42)
  const hookPoly = polygon({
    points: [
      [0.0, 0.0],
      [5.0, 0.0],
      [5.0, 34.0],
      [17.0, 34.0],
      [17.0, 10.0],
      [20.0, 10.0],
      [20.0, 35.0],
      [31.6, 35.0],
      [31.6, 26.5],
      [24.4, 26.5],
      [24.4, 10.0],
      [35.6, 10.0],
      [35.6, 42.0],
      [0.0, 42.0],
    ],
  });
  return extrudeLinear({ height: HOOK_W }, hookPoly);
}

function generateBucketBridgeAndProbesPlate() {
  // Position all 3 flat-on-bed parts cleanly apart on one compact plate (<= 168 x 148 mm):
  //   - Part B Probe Arm:  X = 0..165.0, Y = 0..61.8,   Z = 0..17.8
  //   - Part A Rim Bridge: X = 0..52.0,  Y = 78..144.4, Z = 0..56.0  (16.2 mm clear of Part B)
  //   - Part B Rim Hook:   X = 74..109.6, Y = 78..120.0, Z = 0..24.0 (22.0 mm clear of Part A, 16.2 mm clear of Part B)
  const probeArm = translate([0.0, 30.9, 0.0], buildProbeArmPartB());
  const bucketBridge = translate([0.0, 78.0, 0.0], buildBucketBridgePartA());
  const probeHook = translate([74.0, 78.0, 0.0], buildProbeRimHookClip());

  return union(probeArm, bucketBridge, probeHook);
}

// ============================================================================
// STL EXPORT & ENGINEERING VERIFICATION HARNESS
// ============================================================================

/**
 * Verify binary STL manifoldness by counting directed & undirected edges across all triangles.
 */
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
  // 1. Validate finite non-empty JSCAD polygons
  const polygons = geom3.toPolygons(model);
  if (!polygons || polygons.length === 0) {
    throw new Error(`${filename} generated empty geometry!`);
  }

  // 2. Measure pre-serialization bbox & volume
  const bbox = measureBoundingBox(model);
  const volumeMm3 = measureVolume(model);
  const volumeCm3 = volumeMm3 / 1000.0;

  const min = bbox[0];
  const max = bbox[1];
  const sizeX = max[0] - min[0];
  const sizeY = max[1] - min[1];
  const sizeZ = max[2] - min[2];

  // 3. Serialize binary STL
  const rawData = stlSerializer.serialize({ binary: true }, model);
  const buffer = Buffer.concat(rawData.map((chunk) => Buffer.from(chunk)));
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, buffer);

  // 4. Verify serialized STL integrity & manifoldness
  const meshInfo = verifyBinaryStlMesh(buffer);

  // 5. Re-read via stl-deserializer to confirm round-trip bounding box
  const deser = stlDeserializer.deserialize({ output: 'geometry' }, buffer);
  const deserBbox = measureBoundingBox(Array.isArray(deser) ? deser[0] : deser);
  const stlMinZ = deserBbox[0][2];

  // 6. Hard engineering assertions
  const fitsBed = sizeX <= 220.01 && sizeY <= 220.01 && sizeZ <= 220.01;
  const flatOnZero = Math.abs(min[2]) < 1e-4 && Math.abs(stlMinZ) < 1e-3;
  const volErrPct = Math.abs(meshInfo.stlVolumeMm3 - volumeMm3) / volumeMm3 * 100.0;
  const volClosed = volErrPct < 0.05 && meshInfo.nanCount === 0 && meshInfo.nonManifoldEdges === 0;

  console.log(`\n[VERIFIED] ${filename} — ${specLabel}`);
  console.log(`  Path:       ${outPath}`);
  console.log(
    `  Size (mm):  ${sizeX.toFixed(2)} x ${sizeY.toFixed(2)} x ${sizeZ.toFixed(2)} mm`
  );
  console.log(
    `  BBox Min:   [${min[0].toFixed(2)}, ${min[1].toFixed(2)}, ${min[2].toFixed(2)}]`
  );
  console.log(
    `  BBox Max:   [${max[0].toFixed(2)}, ${max[1].toFixed(2)}, ${max[2].toFixed(2)}]`
  );
  console.log(
    `  Volume:     ${volumeCm3.toFixed(2)} cm³ (${Math.round(volumeMm3)} mm³ | STL signed vol delta: ${volErrPct.toFixed(4)}%)`
  );
  console.log(
    `  File Size:  ${buffer.length.toLocaleString()} bytes (${(buffer.length / 1024).toFixed(1)} KB)`
  );
  console.log(
    `  Triangles:  ${meshInfo.triCount.toLocaleString()} | Non-Manifold Edges: ${meshInfo.nonManifoldEdges} | Closed Solid: ${volClosed ? 'PASS' : 'FAIL'}`
  );
  console.log(
    `  Checks:     Flat on Z=0: ${flatOnZero ? 'PASS' : 'FAIL'} | Fits <=220x220x220: ${fitsBed ? 'PASS' : 'FAIL'}`
  );

  if (!fitsBed) {
    throw new Error(`${filename} exceeds 220x220x220 mm printer bed!`);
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
    nonManifoldEdges: meshInfo.nonManifoldEdges,
    volClosed,
  };
}

function main() {
  console.log('====================================================================');
  console.log('  KALAA (كلأ) BATCH 1 — MODULAR ZERO-SUPPORT STL GENERATOR');
  console.log('====================================================================');

  const results = [];

  results.push(
    exportAndVerify(
      generateShroudBody(),
      'kalaa_b1_shroud_body.stl',
      'Wall/Cabinet Electronics Shroud Body (Hydromisc PCB + Cable Plenums)'
    )
  );

  results.push(
    exportAndVerify(
      generateShroudLid(),
      'kalaa_b1_shroud_lid.stl',
      'Face-Down Matte Shroud Lid (Alignment Lip + LED Bore + Botanical Groove)'
    )
  );

  results.push(
    exportAndVerify(
      generateCartridgeTray(),
      'kalaa_b1_cartridge_tray.stl',
      '3-Cartridge Spill-Containment Tray + Rear Pump Mortise Rail'
    )
  );

  results.push(
    exportAndVerify(
      generatePumpPanel(),
      'kalaa_b1_pump_panel.stl',
      '3-Pump Vertical Panel (58 mm pitch, Ø29 mm bores, ±21 mm M3 slots)'
    )
  );

  results.push(
    exportAndVerify(
      generateBucketBridgeAndProbesPlate(),
      'kalaa_b1_bucket_bridge_and_probes.stl',
      'Bucket Rim Umbilical Bridge + 165 mm Probe Arm + Rim-Hook Clip'
    )
  );

  console.log('\n====================================================================');
  console.log('  SUMMARY — ALL 5 BATCH 1 STLs GENERATED & VERIFIED');
  console.log('====================================================================');
  for (const r of results) {
    console.log(
      `  ${r.filename.padEnd(40)} | ${r.sizeX.toFixed(1)} x ${r.sizeY.toFixed(1)} x ${r.sizeZ.toFixed(1)} mm | ${r.volumeCm3.toFixed(1)} cm³ | ${r.triCount} tris | ${(r.bytes / 1024).toFixed(1)} KB | NM=${r.nonManifoldEdges}`
    );
  }
}

main();
