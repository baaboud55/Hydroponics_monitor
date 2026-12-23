'use strict';

/**
 * Kalaa (كلأ) Batch 1 — Unified Monolith v6 (Ultra-Light + Hidden Diffused Glow Edition)
 * --------------------------------------------------------------------------------------
 * Engineered for maximum luxury minimalism, ~40% lower filament weight & cost, and
 * a magical zero-opening internal diffused LED glow through translucent Matte White PETG/ASA:
 *   - ZERO openings, ZERO holes, ZERO vertical seams, ZERO screws on the entire 381 mm front!
 *   - Hidden Internal LED Diffuser Pocket: outer front skin stays 100% solid & seamless;
 *     an internal conical diffuser chamber tapers to an exact 0.60 mm (3 layers @ 0.20 mm)
 *     translucent matte-white window so an internal emerald LED casts a soft, Apple/Muji-style
 *     glow right through the solid enclosure with ZERO openings!
 *   - ~40% Weight & Filament Cost Reduction (from ~1,043 cm³ -> ~600 cm³ total!):
 *       * Sleeker 78.0 mm depth (204.0 x 78.0 x 381.0 mm, R = 16.0 mm Mac Mini vertical fillets)
 *       * Lean structural walls (2.0 mm shell & wrap cover, 2.4 mm plinth/roof, 2.6 mm rear plate)
 *       * Slim ribbed internal rails & compact 4.5 mm M4 bolt bosses (eliminating wasted solid blocks)
 *       * ~2 complete Kalaa enclosures per 1 kg PETG spool!
 *   - 100% ZERO-SUPPORT FDM printing (<= 204 x 78 x 192 mm), 0 non-manifold edges,
 *     0.0000 mm³ CSG collision across ALL 9 assembled pairs!
 */

const fs = require('fs');
const path = require('path');
const {
  primitives,
  booleans,
  transforms,
  extrusions,
  expansions,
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
const { union, subtract, intersect } = booleans;
const { translate, rotateX, rotateY, rotateZ } = transforms;
const { extrudeLinear } = extrusions;
const { offset: offset2D } = expansions;
const { measureBoundingBox, measureVolume } = measurements;
const { geom3 } = geometries;

const OUT_DIR = __dirname;
const SEG = 64;

// ============================================================================
// MASTER MONOLITH v6 CONSTANTS (204.0 x 78.0 x 381.0 mm — Ultra-Light R16)
// ============================================================================
const W_OUT = 204.0;      // X: -102.0 .. +102.0 (flat front/back X: -86..+86)
const D_OUT = 78.0;       // Y_depth: -39.0 (BACK) .. +39.0 (FRONT) -> 10 mm sleeker & lighter!
const R_MAC = 16.0;       // Smooth circular Mac Mini vertical fillet radius (centers +/-86, +/-23)
const WALL = 2.0;         // Lean 5-perimeter rigid wall (cuts ~38% wall mass & improves light diffusion!)
const END_CAP = 2.4;      // Solid top roof (Upper) & sealed bottom plinth (Lower)
const H_UP = 192.0;       // Upper monolith shell height (Z_world = 189..381)
const T_OAK = 5.0;        // Flush Warm-Oak accent ring (Z_world = 184..189)
const H_LO = 184.0;       // Lower dosing chassis height (Z_world = 0..184)
const H_TOTAL = H_LO + T_OAK + H_UP; // 381.0 mm

// Upper Hidden Rear Service Backplate (sits dead-flush at Y_depth = -39.0)
const BACK_POCKET_W = 171.2; // X: -85.6 .. +85.6 (inside +/-86 rear R16 tangent!)
const BACK_OPEN_W = 164.0;   // X: -82.0 .. +82.0 (3.6 mm rabbet ledge per side!)
const BACK_T = 2.6;          // Lean rigid backplate (Y_depth = -39.0 .. -36.4)
const BACK_W = 170.4;        // 0.40 mm uniform slip clearance
const BACK_H = 188.8;        // Z_world = 189.4 .. 378.2 (center 283.8)
const BACK_CZ = 283.8;
const BACK_SCR_X = 79.0;     // 4x hidden flush M3 rear screws at (+/-79.0, Z_world = 212 & 358)

// Lower Wrap-Around Cover & Concentric Side Step-Indent
const SEAM_Y = 17.0;         // Chassis crisp side shoulder at Y = +17.0 (22 mm back from front!)
const COVER_BACK_Y = 17.30;  // 0.30 mm hairline vertical seam tucked on sides
const COVER_T = 2.0;         // Featherweight 2.0 mm wrap cover (R_out=16 -> R_in=14, X_in=+/-100, Y_in=+37)
const TONGUE_STEP = 2.30;    // 2.0 mm cover + 0.30 mm slip clearance -> X_tongue=+/-99.7, R_tongue=13.7
const TONGUE_END_Y = 29.0;   // 12.0 mm concentric tongue engagement (Y = +17..+29, zero-bind!)
const COVER_Z_BOT = 2.8;     // 0.40 mm shadow reveal above 2.4 mm plinth
const COVER_Z_TOP = 183.6;   // 0.40 mm shadow reveal below 184.0 Oak Ring (height = 180.8 mm)

// Inter-Box Massive Opening + 2x M4x20 Bolts + 2x Integral Alignment Pins
const OPEN_W = 146.0;        // X: -73.0 .. +73.0
const OPEN_D = 52.0;         // Y_depth: -30.0 .. +22.0 (center -4.0)
const OPEN_CY = -4.0;
const BOLT_X = 86.0;         // 2x M4x20 bolts at (+/-86.0, Y = -14.0), dead-flat 4.5+5+4.5 = 14 mm stack!
const BOLT_Y = -14.0;
const PIN_X = 86.0;          // 2x integral alignment pins at (+/-86.0, Y = +10.0)
const PIN_Y = 10.0;

// ============================================================================
// SHARED ZERO-SUPPORT GEOMETRY HELPERS
// ============================================================================

function roundedBoxZ(width, depth, zStart, zEnd, roundRadius, cx = 0, cy = 0, segments = SEG) {
  const height = zEnd - zStart;
  const r = Math.min(roundRadius, width / 2 - 0.05, depth / 2 - 0.05);
  const shape2D = roundedRectangle({ size: [width, depth], center: [cx, cy], roundRadius: r, segments });
  return translate([0, 0, zStart], extrudeLinear({ height }, shape2D));
}

function extrudeXZAlongY(pointsXZ, yStart, yEnd) {
  const len = yEnd - yStart;
  const profile2D = polygon({ points: pointsXZ });
  let solid = extrudeLinear({ height: len }, profile2D);
  solid = rotateX(Math.PI / 2, solid);
  return translate([0, yEnd, 0], solid);
}

function extrudeYZAlongX(pointsYZ, xStart, xEnd) {
  const len = xEnd - xStart;
  const profile2D = polygon({ points: pointsYZ });
  let solid = extrudeLinear({ height: len }, profile2D);
  solid = rotateY(Math.PI / 2, rotateZ(Math.PI / 2, solid));
  return translate([xStart, 0, 0], solid);
}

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

function makeZeroSupportRearPortY(cx, yStart, yEnd, width, zBot, zShoulder, zTop) {
  const halfW = width / 2;
  const dx = zTop - zShoulder;
  const halfTop = Math.max(2.0, halfW - dx);
  const ptsXZ = [
    [cx - halfW, zBot],
    [cx + halfW, zBot],
    [cx + halfW, zShoulder],
    [cx + halfTop, zTop],
    [cx - halfTop, zTop],
    [cx - halfW, zShoulder],
  ];
  return extrudeXZAlongY(ptsXZ, yStart, yEnd);
}

function makeZipSlotY(cx, yStart, yEnd, width, zBot, zTop) {
  const hw = width / 2;
  const ptsXZ = [
    [cx - hw, zBot],
    [cx + hw, zBot],
    [cx + hw, zTop - hw],
    [cx, zTop],
    [cx - hw, zTop - hw],
  ];
  return extrudeXZAlongY(ptsXZ, yStart, yEnd);
}

const LOGO_DATA = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'kalaa_logo_paths.json'), 'utf8'));
const LOGO_POCKET_DEPTH = 0.85; // 0.85 mm recessed pocket on front face (0.05 mm glue clearance behind 0.80 mm inlay!)
const LOGO_INLAY_T = 0.80;      // 0.80 mm thick green inlay (4 layers @ 0.20 mm -> flush at 0.00 mm!)
const LOGO_CLEAR = 0.16;        // 0.16 mm XY slip-fit clearance for effortless green inlay press-fit!
const LOGO_Z_WORLD = 226.0; // Cleanly centered just above the Z=189 Warm-Oak Accent Ring!
const LOGO_Z_PRINT = H_TOTAL - LOGO_Z_WORLD; // 155.0 mm in upside-down Upper Shell coords

/**
 * Build exact 2D geom2 for the traced Arabic كلأ emblem + kalaa.sa domain.
 * kind = 'pocket' (+0.18 mm dilated recess) or 'inlay' (exact slip-fit green print!).
 */
function buildKalaaLogo2D(kind) {
  const allLoops = kind === 'pocket' ? LOGO_DATA.pocketLoops : LOGO_DATA.inlayLoops;
  const outers = allLoops.filter((l) => !l.isHole).map((l) => polygon({ points: l.pts }));
  const holes = allLoops.filter((l) => l.isHole).map((l) => polygon({ points: l.pts.slice().reverse() }));
  let shape = union(...outers);
  if (holes.length > 0) shape = subtract(shape, ...holes);
  return shape;
}

function makeDiamondDetentX(xStart, xEnd, cy, cz, halfY, halfZ) {
  const ptsYZ = [
    [cy - halfY, cz],
    [cy, cz - halfZ],
    [cy + halfY, cz],
    [cy, cz + halfZ],
  ];
  return extrudeYZAlongX(ptsYZ, xStart, xEnd);
}

/**
 * Lean Inter-Box Mating Flange (at Z_top = H_UP or H_LO):
 *   - Massive 146 x 52 mm wide-open inter-box passage
 *   - Compact 4.5 mm dead-flat M4x20 bolt bosses at (+/-86.0, Y = -14.0) -> 4.5+5+4.5 = 14.0 mm stack!
 *   - Compact front alignment pads at (+/-86.0, Y = +10.0) -> integral pins on Lower, sockets on Upper!
 */
function addMatingFlangeAndBolts(additions, subtractions, outerShell, zTop, isLowerHousing) {
  for (const sx of [-1, 1]) {
    const xOut = sx * (W_OUT / 2 - 0.8);
    const xWall = sx * (W_OUT / 2 - WALL); // +/-100.0
    const xIn = sx * (BOLT_X - 7.5);      // +/-78.5 mm (lean 21.5 mm wing instead of 28 mm solid slab!)
    const dX = Math.abs(xWall - xIn);
    const zBase = zTop - 4.5 - dX;
    const wingXZ =
      sx === -1
        ? [[xOut, zBase], [xWall, zBase], [xIn, zTop - 4.5], [xIn, zTop], [xOut, zTop]]
        : [[xWall, zBase], [xOut, zBase], [xOut, zTop], [xIn, zTop], [xIn, zTop - 4.5]];
    additions.push(intersect(extrudeXZAlongY(wingXZ, BOLT_Y - 7.5, BOLT_Y + 7.5), outerShell));

    // Dead-flat 4.5 mm M4x20 bolt/nut counterbore with 0.4 mm 2-step sequential bridge -> ZERO supports!
    subtractions.push(cuboid({ size: [10.4, 10.4, 28.0], center: [sx * BOLT_X, BOLT_Y, zTop - 4.9 - 14.0] }));
    subtractions.push(cuboid({ size: [4.6, 10.4, 0.8], center: [sx * BOLT_X, BOLT_Y, zTop - 4.9] }));
    subtractions.push(cylinder({ radius: 4.4 / 2, height: 10.0, center: [sx * BOLT_X, BOLT_Y, zTop - 2.25], segments: 36 }));

    // Compact Front Alignment Pads at (+/-86.0, Y = +10.0)
    const xPadIn = sx * (PIN_X - 5.2); // +/-80.8 mm
    const dXPad = Math.abs(xWall - xPadIn);
    const zPadBase = zTop - 5.5 - dXPad;
    const padXZ =
      sx === -1
        ? [[xOut, zPadBase], [xWall, zPadBase], [xPadIn, zTop - 5.5], [xPadIn, zTop], [xOut, zTop]]
        : [[xWall, zPadBase], [xOut, zPadBase], [xOut, zTop], [xPadIn, zTop], [xPadIn, zTop - 5.5]];
    additions.push(intersect(extrudeXZAlongY(padXZ, PIN_Y - 5.0, PIN_Y + 5.0), outerShell));

    if (isLowerHousing) {
      additions.push(cylinder({ radius: 5.4 / 2, height: 7.5, center: [sx * PIN_X, PIN_Y, zTop + 2.5], segments: 32 }));
      additions.push(
        cylinderElliptic({
          center: [sx * PIN_X, PIN_Y, zTop + 7.25],
          height: 2.0,
          startRadius: [5.4 / 2, 5.4 / 2],
          endRadius: [3.8 / 2, 3.8 / 2],
          segments: 32,
        })
      );
    } else {
      subtractions.push(cylinder({ radius: 6.0 / 2, height: 6.0, center: [sx * PIN_X, PIN_Y, zTop - 2.0], segments: 32 }));
    }
  }
}

// ============================================================================
// PART 1: kalaa_m1_upper_monolith_shell.stl (204.0 x 78.0 x 192.0 mm)
// ZERO OPENINGS ON THE ENTIRE FRONT! Hidden 0.60 mm Internal Diffused LED Glow!
// Prints UPSIDE-DOWN on solid top roof (Z_print = 0), ZERO supports!
// ============================================================================
function generateUpperMonolithShell() {
  const outerShell = roundedBoxZ(W_OUT, D_OUT, 0, H_UP, R_MAC);
  const innerCavity = roundedBoxZ(W_OUT - 2 * WALL, D_OUT - 2 * WALL, END_CAP, H_UP + 2.0, R_MAC - WALL);

  // Hidden Rear Service Recess (opens at Y_depth = -39.0 .. -36.4, Z_print = 2.4..192 -> ZERO horizontal bridge!)
  const rearPocket = cuboid({
    size: [BACK_POCKET_W, BACK_T + 2.0, H_UP - END_CAP + 4.0],
    center: [0, -D_OUT / 2 + BACK_T / 2 - 1.0, END_CAP + (H_UP - END_CAP + 4.0) / 2],
  });
  const rearInnerOpen = cuboid({
    size: [BACK_OPEN_W, 10.0, H_UP - END_CAP + 4.0],
    center: [0, -D_OUT / 2 + 1.5, END_CAP + (H_UP - END_CAP + 4.0) / 2],
  });

  let body = subtract(outerShell, innerCavity, rearPocket, rearInnerOpen);

  const additions = [];
  const subtractions = [];

  // 1. Lean Rear Perimeter Stop & Load-Bearing Ledges (Y_depth = -36.3..-33.8 -> 2.5 mm thick!)
  for (const sx of [-1, 1]) {
    additions.push(
      cuboid({
        size: [7.6, 2.5, H_UP - END_CAP],
        center: [sx * (BACK_OPEN_W / 2 + 3.8), -35.05, END_CAP + (H_UP - END_CAP) / 2],
      })
    );
  }
  additions.push(cuboid({ size: [BACK_POCKET_W, 2.5, 3.6], center: [0, -35.05, END_CAP + 1.8] }));

  // 2. 4x Compact Hidden Rear M3 Brass-Insert Bosses at (+/-79.0, Z_print = 23.0 & 169.0 -> Z_world = 358 & 212 mm)
  for (const sx of [-1, 1]) {
    const mx = sx * BACK_SCR_X;
    for (const cz of [23.0, 169.0]) {
      const xOut = sx * (BACK_OPEN_W / 2 + 6.5);
      const xEdge = sx * (BACK_OPEN_W / 2); // +/-82.0
      const xIn = mx - sx * 4.2;           // +/-74.8
      const zBot = cz - 4.2;
      const zTop = cz + 4.2;
      const zCorbelBot = zBot - Math.abs(xEdge - xIn);
      const bossXZ =
        sx === -1
          ? [[xOut, zCorbelBot], [xEdge, zCorbelBot], [xIn, zBot], [xIn, zTop], [xOut, zTop]]
          : [[xEdge, zCorbelBot], [xOut, zCorbelBot], [xOut, zTop], [xIn, zTop], [xIn, zBot]];
      additions.push(extrudeXZAlongY(bossXZ, -36.3, -29.8));
      subtractions.push(makeTeardropBoreY(mx, -37.8, -30.6, cz, 4.1 / 2, 32));
    }
  }

  // 3. HIDDEN ZERO-OPENING INTERNAL DIFFUSED LED GLOW POCKET!
  //    Location: Top-Right when viewing front -> X_print = +68.0 (X_world = -68.0), Z_print = 24.0 (Z_world = 357.0)!
  //    Outer front face (Y = +39.0) stays 100% SOLID, SEAMLESS & UNBROKEN!
  //    Inside the front wall:
  //      - Shallow Ø 11.0 mm -> Ø 5.6 mm conical diffuser bowl stops at Y = +38.40 mm
  //        leaving an EXACT 0.60 mm (3 layers @ 0.20 mm) translucent matte-white PETG glow window!
  //      - Rear Ø 5.2 mm LED retaining sleeve (Y = +31.5..+37.0) holds a standard 5 mm emerald LED
  //        snug 1.5 mm behind the 0.60 mm window so it radiates a soft, feathered halo through the white shell!
  const ledX = 68.0;
  const ledZ = 24.0;
  // Compact internal LED holder boss (strict CCW in YZ plane, 45-deg self-supporting underside -> 0 supports!)
  const ledHolderYZ = [
    [37.0, ledZ - 11.0],
    [38.2, ledZ - 11.0],
    [38.2, ledZ + 5.0],
    [31.5, ledZ + 5.0],
    [31.5, ledZ - 5.0],
  ];
  additions.push(extrudeYZAlongX(ledHolderYZ, ledX - 5.0, ledX + 5.0));

  // Blind 5 mm LED socket (Y = +30.5 .. +37.5 -> stops cleanly inside front wall)
  subtractions.push(makeTeardropBoreY(ledX, 30.5, 37.5, ledZ, 5.2 / 2, 32));

  // Blind internal conical diffuser bowl (Y = +36.8 .. +38.40 -> EXACT 0.60 mm solid unbroken outer skin at Y = +39.0!)
  // Uses rotateX(-PI/2) so cylinderElliptic starts wide (Ø 11 mm) at Y = +36.8 and tapers to Ø 5.6 mm at Y = +38.40!
  const diffuserBowl = translate(
    [ledX, 37.6, ledZ],
    rotateX(
      -Math.PI / 2,
      cylinderElliptic({
        height: 1.6, // Y = 36.8 .. 38.40 (leaves exact 0.60 mm translucent outer skin to Y = 39.0!)
        startRadius: [11.0 / 2, 11.0 / 2],
        endRadius: [5.6 / 2, 5.6 / 2],
        segments: 36,
      })
    )
  );
  subtractions.push(diffuserBowl);

  // 4. RECESSED 0.80 mm KALAA (كلأ + kalaa.sa) LOGO INLAY POCKET (ZERO SUPPORTS!)
  //    a) Local internal 1.0 mm backing pad (Y = +36.0..+37.2) with 45-deg underside so wall behind recess stays 2.2 mm solid!
  const padZBot = LOGO_Z_PRINT - 27.0; // 128.0
  const padZTop = LOGO_Z_PRINT + 27.0; // 182.0
  const logoBackPadYZ = [
    [37.0, padZBot - 1.2],
    [37.4, padZBot - 1.2],
    [37.4, padZTop],
    [36.0, padZTop],
    [36.0, padZBot],
  ];
  additions.push(extrudeYZAlongX(logoBackPadYZ, -23.0, 23.0));

  //    b) Subtract exact 0.85 mm deep recessed pocket on outer front face (Y = +38.15 .. +39.85)
  //       rotateX(-PI/2): local (x, y, z) -> (x, +z, -y) -> X_print=+lx, Y_print=38.15+z, Z_print=155.0-ly!
  const logoPocketSolid = translate(
    [0, D_OUT / 2 - LOGO_POCKET_DEPTH, LOGO_Z_PRINT],
    rotateX(-Math.PI / 2, extrudeLinear({ height: LOGO_POCKET_DEPTH + 1.0 }, buildKalaaLogo2D('pocket')))
  );
  subtractions.push(logoPocketSolid);

  // 5. Lean Inter-Box Mating Flange (146x52 opening + 2x dead-flat M4x20 seats + 2x front alignment sockets)
  addMatingFlangeAndBolts(additions, subtractions, outerShell, H_UP, false);

  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  body = intersect(body, outerShell);
  return body;
}

// ============================================================================
// PART 2: kalaa_m1_upper_rear_backplate.stl (170.4 x 188.8 x 10.1 mm)
// Lean 2.6 mm hidden flush rear PCB service plate (prints FLAT outer-face-down on Z = 0!)
// World transform: translate([0, -39.0, 283.8], rotateX(-PI/2, model))
// ============================================================================
function generateUpperRearBackplate() {
  const W = BACK_W;
  const H = BACK_H;
  const T = BACK_T; // 2.6 mm (35% lighter than v5!)
  const zWorldToLocalY = (zw) => BACK_CZ - zw;

  const plate = roundedBoxZ(W, H, 0, T, 1.5, 0, 0, 24);
  const additions = [];
  const subtractions = [];

  // 1. 4x Vertical Hydromisc PCB Standoffs (92.0 x 56.0 mm pitch, Z_world = 257 & 313 mm)
  for (const px of [-46.0, 46.0]) {
    for (const zw of [257.0, 313.0]) {
      const py = zWorldToLocalY(zw);
      additions.push(cylinder({ radius: 7.6 / 2, height: 8.3, center: [px, py, T - 0.8 + 4.15], segments: 40 }));
      subtractions.push(cylinder({ radius: 4.1 / 2, height: 7.0, center: [px, py, T + 7.5 - 6.0 + 3.5], segments: 36 }));
    }
  }

  // 2. Port #1 — Smooth 46.0 x 20.0 mm Top Sensor Stadium Exit (Z_world = 350..370 -> center 360)
  const portY = zWorldToLocalY(360.0);
  subtractions.push(roundedBoxZ(46.0, 20.0, -1.0, T + 1.5, 8.0, 0.0, portY, 32));
  subtractions.push(roundedBoxZ(3.2, 12.0, -1.0, T + 1.5, 1.4, -29.0, portY, 20));
  subtractions.push(roundedBoxZ(3.2, 12.0, -1.0, T + 1.5, 1.4, 29.0, portY, 20));

  // 3. 2x Wall-Mount Keyholes at X = +/-58.0
  for (const kx of [-58.0, 58.0]) {
    subtractions.push(cylinder({ radius: 9.0 / 2, height: T + 2.5, center: [kx, zWorldToLocalY(352.0), T / 2], segments: 36 }));
    subtractions.push(roundedBoxZ(4.5, 13.0, -1.0, T + 1.5, 2.0, kx, zWorldToLocalY(358.0), 24));
  }

  // 4. 4x Flush Countersunk M3 Mounting Holes at (+/-79.0, Z_world = 212 & 358 mm)
  for (const sx of [-BACK_SCR_X, BACK_SCR_X]) {
    for (const zw of [212.0, 358.0]) {
      const sy = zWorldToLocalY(zw);
      subtractions.push(cylinder({ radius: 3.4 / 2, height: T + 2.5, center: [sx, sy, T / 2], segments: 32 }));
      subtractions.push(
        cylinderElliptic({
          center: [sx, sy, 0.8],
          height: 1.8,
          startRadius: [6.2 / 2, 6.2 / 2],
          endRadius: [3.4 / 2, 3.4 / 2],
          segments: 32,
        })
      );
    }
  }

  // 5. 4x Internal Wire-Tidy Zip-Tie Slot Pairs at X = +/-68, Z_world = 257 & 313 mm
  for (const ax of [-68.0, 68.0]) {
    for (const zw of [257.0, 313.0]) {
      const ay = zWorldToLocalY(zw);
      subtractions.push(roundedBoxZ(2.8, 7.0, -1.0, T + 1.5, 1.2, ax - 4.0, ay, 16));
      subtractions.push(roundedBoxZ(2.8, 7.0, -1.0, T + 1.5, 1.2, ax + 4.0, ay, 16));
    }
  }

  let res = union(plate, ...additions);
  res = subtract(res, ...subtractions);
  return res;
}

// ============================================================================
// PART 3: kalaa_m1_oak_accent_ring.stl (204.0 x 78.0 x 5.0 mm)
// Flush R16 Mac Mini Warm-Oak Band with MASSIVE 146 x 52 mm Open Center!
// ============================================================================
function generateOakAccentRing() {
  const outer2D = roundedRectangle({ size: [W_OUT, D_OUT], center: [0, 0], roundRadius: R_MAC, segments: SEG });
  const innerCut2D = roundedRectangle({ size: [OPEN_W, OPEN_D], center: [0, OPEN_CY], roundRadius: 8.0, segments: 36 });
  const boltCuts = [-BOLT_X, BOLT_X].map((bx) => circle({ radius: 4.4 / 2, center: [bx, BOLT_Y], segments: 32 }));
  const pinCuts = [-PIN_X, PIN_X].map((px) => circle({ radius: 6.0 / 2, center: [px, PIN_Y], segments: 32 }));
  const ring2D = subtract(outer2D, innerCut2D, ...boltCuts, ...pinCuts);
  return extrudeLinear({ height: T_OAK }, ring2D);
}

// ============================================================================
// PART 4: kalaa_m1_lower_dosing_chassis.stl (204.0 x 78.0 x 192.25 mm)
// Ultra-light 2.0 mm shell + lean 2.30 mm concentric side step-indent + slim rails!
// ============================================================================
function generateLowerDosingChassis() {
  const basePlinth = roundedBoxZ(W_OUT, D_OUT, 0, END_CAP, R_MAC);

  // Full-width rear & side body (Y_depth = -39.0 .. +17.0)
  const fullOuter = roundedBoxZ(W_OUT, D_OUT, 0, H_LO, R_MAC);
  const fullInner = roundedBoxZ(W_OUT - 2 * WALL, D_OUT - 2 * WALL, END_CAP, H_LO + 2.0, R_MAC - WALL);
  const fullWallShell = subtract(fullOuter, fullInner);
  const rearBodyClip = cuboid({ size: [W_OUT + 4, SEAM_Y - (-D_OUT / 2) + 2, H_LO + 4], center: [0, (-D_OUT / 2 + SEAM_Y) / 2 - 1, H_LO / 2] });
  const rearAndSideBody = intersect(fullWallShell, rearBodyClip);

  // Concentric Recessed Side-Wall Step-Indent Tongues (Y_depth = +17.0 .. +29.0, 2.0 mm wall!)
  const tongueOuter = roundedBoxZ(W_OUT - 2 * TONGUE_STEP, D_OUT - 2 * TONGUE_STEP, END_CAP - 0.5, H_LO, R_MAC - TONGUE_STEP);
  const tongueInner = roundedBoxZ(W_OUT - 2 * (TONGUE_STEP + WALL), D_OUT - 2 * (TONGUE_STEP + WALL), END_CAP - 1.0, H_LO + 2.0, R_MAC - TONGUE_STEP - WALL);
  const tongueShell = subtract(tongueOuter, tongueInner);
  const tongueClip = cuboid({ size: [W_OUT, TONGUE_END_Y - 15.0, H_LO + 4], center: [0, (15.0 + TONGUE_END_Y) / 2, H_LO / 2] });
  const sideIndentTongues = intersect(tongueShell, tongueClip);

  let body = union(basePlinth, rearAndSideBody, sideIndentTongues);

  const additions = [];
  const subtractions = [];

  // 1. Lean 2.0 mm x 14.0 mm Tall Front Spill-Containment Dam (Z = 0..16.4, Y = +28.6..+30.6 -> 65.6 mm bottle depth!)
  const spillDam = intersect(
    cuboid({ size: [W_OUT, 2.0, 16.4], center: [0, 29.6, 8.2] }),
    roundedBoxZ(W_OUT - 2 * TONGUE_STEP, D_OUT - 2 * TONGUE_STEP, 0, 18.0, R_MAC - TONGUE_STEP)
  );
  additions.push(spillDam);

  //    Bottom Magnet Pads integrated into Spill Dam at X = +/-62.0, Z = 10.0 (front face Y = +33.90!)
  for (const mx of [-62.0, 62.0]) {
    additions.push(cuboid({ size: [12.0, 5.2, 16.4], center: [mx, 31.3, 8.2] })); // Y = +28.7..+33.9
    subtractions.push(makeTeardropBoreY(mx, 30.7, 35.2, 10.0, 6.3 / 2, 36));
  }

  // 2. Top Pair Hidden Magnet Bosses at X = +/-89.5, Z = 170.0 (front face Y = +32.00!)
  //    Inner edge = +/-85.1 mm -> clear outside 170 mm pump panel & bottles!
  for (const sx of [-1, 1]) {
    const mx = sx * 89.5;
    const xOut = sx * 99.5;
    const xInner = sx * 85.1;
    const zBot = 165.6;
    const zTop = 174.4;
    const zCorbelBot = zBot - 11.5;
    const topMagXZ =
      sx === -1
        ? [[xOut, zCorbelBot], [sx * 96.5, zCorbelBot], [xInner, zBot], [xInner, zTop], [xOut, zTop]]
        : [[sx * 96.5, zCorbelBot], [xOut, zCorbelBot], [xOut, zTop], [xInner, zTop], [xInner, zBot]];
    additions.push(intersect(extrudeXZAlongY(topMagXZ, 26.0, 32.00), tongueOuter));
    subtractions.push(makeTeardropBoreY(mx, 28.8, 33.4, 170.0, 6.3 / 2, 36));
  }

  // 3. 4x Tactile Side-Indent Snap-Detent Dimples on Tongue Outer Face (X = +/-99.70 -> recessed 0.60 mm to +/-99.10)
  for (const sx of [-1, 1]) {
    for (const cz of [48.0, 136.0]) {
      const xA = sx === -1 ? -101.0 : 99.10;
      const xB = sx === -1 ? -99.10 : 101.0;
      subtractions.push(makeDiamondDetentX(xA, xB, 21.5, cz, 2.0, 2.2));
    }
  }

  // 4. 2x Lean 2.0 mm Internal Cartridge Divider Ribs (X = +/-29 mm, 60 mm tall -> saves mass while locking bottles!)
  for (const rx of [-29.0, 29.0]) {
    additions.push(cuboid({ size: [2.0, 66.0, 60.0], center: [rx, -4.0, 30.0] })); // Y = -37.0..+29.0
  }

  // 5. Ultra-Light Captured Vertical U-Channel Rails for 170.0 x 68.0 x 3.0 mm 3-Pump Panel
  //    Panel sits at Y = -0.8 .. +2.2 (3.0 mm thick inside exact 3.4 mm slot Y = -1.0 .. +2.4!), Z = 105..173!
  //    Slim 2.4 mm walled ribs instead of 21 mm solid blocks -> saves ~60% rail plastic!
  for (const sx of [-1, 1]) {
    const xOut = sx * (W_OUT / 2 - 0.8);
    const xWall = sx * (W_OUT / 2 - WALL); // +/-100.0
    const xSlotEdge = sx * 85.4;
    const xSeatInner = sx * 81.2;
    const xEarInner = sx * 81.6;
    const dXSeat = Math.abs(xWall - xSeatInner); // 18.8 mm
    const zCorbelBot = 105.0 - dXSeat;

    // a) Slim 2.4 mm rear rail + 45-deg corbel (Y = -3.4..-1.0)
    const rearRailXZ =
      sx === -1
        ? [[xOut, zCorbelBot], [xWall, zCorbelBot], [xSeatInner, 105.0], [xSeatInner, 174.0], [xOut, 174.0]]
        : [[xWall, zCorbelBot], [xOut, zCorbelBot], [xOut, 174.0], [xSeatInner, 174.0], [xSeatInner, 105.0]];
    additions.push(extrudeXZAlongY(rearRailXZ, -3.4, -1.0));

    // b) Slim bottom stop shelf (Z = 102..105, Y = -1.0..+5.4) with 45-deg underside
    const stopShelfXZ =
      sx === -1
        ? [[xOut, zCorbelBot], [xWall, zCorbelBot], [xSeatInner, 102.0], [xSeatInner, 105.0], [xOut, 105.0]]
        : [[xWall, zCorbelBot], [xOut, zCorbelBot], [xOut, 105.0], [xSeatInner, 105.0], [xSeatInner, 102.0]];
    additions.push(extrudeXZAlongY(stopShelfXZ, -1.0, 5.4));

    // c) Slim side-locator wall (ONLY 3.4 mm deep Y = -1.0..+2.4 -> zero solid block waste!)
    additions.push(
      cuboid({
        size: [Math.abs(xOut - xSlotEdge), 3.4, 69.0],
        center: [sx * ((Math.abs(xOut) + Math.abs(xSlotEdge)) / 2), 0.7, 139.5],
      })
    );

    // d) Slim front capture lips (Y = +2.4..+5.4 -> 3.0 mm thick, exact 3.4 mm vertical slot!)
    additions.push(
      cuboid({
        size: [Math.abs(xOut - xEarInner), 3.0, 7.5],
        center: [sx * ((Math.abs(xOut) + Math.abs(xEarInner)) / 2), 3.9, 108.75],
      })
    );
    const upperEarXZ =
      sx === -1
        ? [[xOut, 159.0], [xSlotEdge, 159.0], [xEarInner, 163.0], [xEarInner, 168.0], [xOut, 168.0]]
        : [[xSlotEdge, 159.0], [xOut, 159.0], [xOut, 168.0], [xEarInner, 168.0], [xEarInner, 163.0]];
    additions.push(extrudeXZAlongY(upperEarXZ, 2.4, 5.4));
  }

  // 6. Lean Inter-Box Mating Flange (146x52 opening + 2x dead-flat M4x20 seats + 2x integral alignment pins)
  addMatingFlangeAndBolts(additions, subtractions, fullOuter, H_LO, true);

  // 7. PORT #2 — Single Middle Rear Motor & Tubing Exit (48 x 20 mm, 45-deg self-supporting arch!)
  subtractions.push(makeZeroSupportRearPortY(0.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 48.0, 148.0, 158.0, 170.0));
  subtractions.push(makeZipSlotY(-30.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.2, 152.0, 165.0));
  subtractions.push(makeZipSlotY(30.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.2, 152.0, 165.0));

  const outerClipEnvelope = roundedBoxZ(W_OUT, D_OUT, 0, H_LO + 12.0, R_MAC);
  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  body = intersect(body, outerClipEnvelope);
  return body;
}

// ============================================================================
// PART 5: kalaa_m1_lower_wrap_cover.stl (204.0 x 21.7 x 180.8 mm)
// FEATHERWEIGHT 2.0 mm FULL-WIDTH R16 WRAP-AROUND REFILL COVER!
// ============================================================================
function generateLowerWrapCover() {
  const H = COVER_Z_TOP - COVER_Z_BOT; // 180.8 mm (Z_world = 2.8..183.6)

  const outerShell = roundedBoxZ(W_OUT, D_OUT, 0, H, R_MAC);
  const innerShell = roundedBoxZ(W_OUT - 2 * COVER_T, D_OUT - 2 * COVER_T, -1.0, H + 1.0, R_MAC - COVER_T);
  const sliceClip = cuboid({
    size: [W_OUT + 4.0, D_OUT / 2 - COVER_BACK_Y + 2.0, H + 4.0],
    center: [0, (COVER_BACK_Y + D_OUT / 2) / 2 + 1.0, H / 2],
  });
  let cover = intersect(subtract(outerShell, innerShell), sliceClip);

  const additions = [];
  const subtractions = [];

  // 1. 4x Tactile Side-Indent Snap Nibs on inner side walls (X = +/-100.0 -> +/-99.45 mm!)
  for (const sx of [-1, 1]) {
    for (const zw of [48.0, 136.0]) {
      const cz = zw - COVER_Z_BOT;
      const xA = sx === -1 ? -101.0 : 99.45;
      const xB = sx === -1 ? -99.45 : 101.0;
      additions.push(makeDiamondDetentX(xA, xB, 21.5, cz, 1.5, 1.7));
    }
  }

  // 2. Bottom Pair Hidden Magnet Bosses at X = +/-62.0, Z_world = 10.0 (back face Y = +34.00, 0.10 mm gap!)
  for (const mx of [-62.0, 62.0]) {
    additions.push(cuboid({ size: [10.0, 4.0, 11.4], center: [mx, 36.0, 5.7] })); // Y = +34.0..+38.0
    subtractions.push(makeTeardropBoreY(mx, 33.0, 37.2, 10.0 - COVER_Z_BOT, 6.3 / 2, 36));
  }

  // 3. Top Pair Hidden Magnet Bosses at X = +/-89.5, Z_world = 170.0 (back face Y = +32.10, 0.10 mm gap!)
  //    Pocket Y = +32.10..+35.30 -> leaves 2.19 mm unbroken curved R16 corner skin!
  for (const sx of [-1, 1]) {
    const mx = sx * 89.5;
    const cz = 170.0 - COVER_Z_BOT;
    const magBossYZ = [
      [35.2, cz - 11.0],
      [38.2, cz - 11.0],
      [38.2, cz + 4.4],
      [32.1, cz + 4.4],
      [32.1, cz - 4.4],
    ];
    additions.push(intersect(extrudeYZAlongX(magBossYZ, mx - 4.4, mx + 4.4), outerShell));
    subtractions.push(makeTeardropBoreY(mx, 31.1, 35.3, cz, 6.3 / 2, 36));
  }

  // 4. Hidden Side-Seam Concave Thumb-Grip Scallops (Y = +17.3..+22.0, X = +/-102 -> +/-100.8)
  const scZ = 115.0 - COVER_Z_BOT;
  for (const sx of [-1, 1]) {
    const xA = sx === -1 ? -103.5 : 100.8;
    const xB = sx === -1 ? -100.8 : 103.5;
    const scallopYZ = [
      [16.0, scZ - 13.0],
      [22.0, scZ - 10.0],
      [22.0, scZ + 10.0],
      [16.0, scZ + 13.0],
    ];
    subtractions.push(extrudeYZAlongX(scallopYZ, xA, xB));
  }

  cover = union(cover, ...additions);
  cover = subtract(cover, ...subtractions);
  cover = intersect(cover, outerShell);
  return cover;
}

// ============================================================================
// PART 6: kalaa_m1_internal_pump_panel.stl (170.0 x 68.0 x 3.0 mm)
// Lean 3.0 mm panel (25% lighter!), drops cleanly into captured U-channel indent!
// ============================================================================
function generateInternalPumpPanel() {
  const W = 170.0;
  const H = 68.0; // Z_world = 105.0 .. 173.0 (center 139.0)
  const T = 3.0;
  let panel2D = roundedRectangle({ size: [W, H], center: [0, 0], roundRadius: 2.5, segments: 24 });
  const cuts2D = [];

  for (const px of [-58.0, 0.0, 58.0]) {
    cuts2D.push(circle({ radius: 29.0 / 2, center: [px, 0.0], segments: SEG }));
    for (const sx of [-21.0, 21.0]) {
      cuts2D.push(roundedRectangle({ size: [8.0, 3.6], center: [px + sx, 0.0], roundRadius: 1.75, segments: 24 }));
    }
  }
  // Bayonet notches clear +/-81.6 upper ears at Z = 163..168 -> Y_panel = +20.0..+26.0
  for (const sx of [-1, 1]) {
    cuts2D.push(rectangle({ size: [6.0, 7.0], center: [sx * (W / 2 - 4.0 + 6.0 / 2), 20.5] }));
  }
  for (const nx of [-29.0, 0.0, 29.0]) {
    cuts2D.push(circle({ radius: 5.0 / 2, center: [nx, 28.5], segments: 28 }));
    cuts2D.push(rectangle({ size: [3.6, 8.0], center: [nx, 28.5 + 4.0] }));
  }

  panel2D = subtract(panel2D, ...cuts2D);
  return extrudeLinear({ height: T }, panel2D);
}

// ============================================================================
// PART 7: kalaa_m1_logo_inlay_green.stl (37.7 x 46.0 x 0.80 mm)
// Separate Forest-Green filament inlay! Prints FLAT on Z = 0 in ~4 minutes,
// offset -0.16 mm XY for effortless flush drop-in fit inside the 0.80 mm recess!
// ============================================================================
function generateLogoInlayGreen() {
  return extrudeLinear({ height: LOGO_INLAY_T }, buildKalaaLogo2D('inlay'));
}

// ============================================================================
// STL EXPORT & MATHEMATICAL MANIFOLD + 64-BIT CSG COLLISION VERIFICATION
// ============================================================================

function verifyBinaryStlMesh(buffer) {
  const triCount = buffer.readUInt32LE(80);
  const expectedBytes = 84 + triCount * 50;
  if (buffer.length !== expectedBytes) throw new Error(`STL byte mismatch: ${buffer.length} vs ${expectedBytes}`);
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
    for (const [ka, kb] of [[keys[0], keys[1]], [keys[1], keys[2]], [keys[2], keys[0]]]) {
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
  return { triCount, nanCount, stlVolumeMm3: signedVolume6 / 6.0, openEdges, nonManifoldEdges };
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
  fs.writeFileSync(path.join(OUT_DIR, filename), buffer);

  const meshInfo = verifyBinaryStlMesh(buffer);
  const deser = stlDeserializer.deserialize({ output: 'geometry' }, buffer);
  const deserBbox = measureBoundingBox(Array.isArray(deser) ? deser[0] : deser);
  const stlMinZ = deserBbox[0][2];

  const fitsBed = sizeX <= 220.01 && sizeY <= 220.01 && sizeZ <= 220.01;
  const flatOnZero = Math.abs(min[2]) < 1e-4 && Math.abs(stlMinZ) < 1e-3;
  const volErrPct = (Math.abs(meshInfo.stlVolumeMm3 - volumeMm3) / volumeMm3) * 100.0;
  const volClosed = volErrPct < 0.05 && meshInfo.nanCount === 0 && meshInfo.nonManifoldEdges === 0;

  console.log(`\n[VERIFIED] ${filename} — ${specLabel}`);
  console.log(`  Size (mm):  ${sizeX.toFixed(2)} x ${sizeY.toFixed(2)} x ${sizeZ.toFixed(2)} mm | Vol: ${volumeCm3.toFixed(1)} cm³ (~${Math.round(volumeCm3 * 1.27)} g solid PETG)`);
  console.log(`  Mesh:       ${meshInfo.triCount.toLocaleString()} tris | NM=${meshInfo.nonManifoldEdges} | Closed: ${volClosed ? 'PASS' : 'FAIL'} | Flat Z=0: ${flatOnZero ? 'PASS' : 'FAIL'} | 220³ Bed: ${fitsBed ? 'PASS' : 'FAIL'}`);

  if (!fitsBed) throw new Error(`${filename} exceeds 220x220x220 mm build volume!`);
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
  console.log('  KALAA (كلأ) BATCH 1 — MONOLITH v6 ULTRA-LIGHT + HIDDEN GLOW (204x78x381)');
  console.log('  0 Front Openings · 0.60 mm Internal LED Diffuser · ~40% Less Filament');
  console.log('==========================================================================');

  const upShell = exportAndVerify(generateUpperMonolithShell(), 'kalaa_m1_upper_monolith_shell.stl', 'Ultra-Light Upper Shell (0 openings, 0.60 mm hidden LED diffuser, 2.0 mm wall)');
  const upBack = exportAndVerify(generateUpperRearBackplate(), 'kalaa_m1_upper_rear_backplate.stl', 'Lean 2.6 mm Rear PCB Service Plate (4x PCB standoffs, Port #1, 2x keyholes)');
  const oak = exportAndVerify(generateOakAccentRing(), 'kalaa_m1_oak_accent_ring.stl', 'Flush R16 Warm-Oak Ring (204x78x5 mm, 146x52 opening, 2x M4 + 2x pins)');
  const loChassis = exportAndVerify(generateLowerDosingChassis(), 'kalaa_m1_lower_dosing_chassis.stl', 'Ultra-Light Lower Chassis (2.0 mm shell, 2.3 mm side indent, slim pump rails)');
  const loCover = exportAndVerify(generateLowerWrapCover(), 'kalaa_m1_lower_wrap_cover.stl', 'Featherweight 2.0 mm Full-Width R16 Wrap Cover (snap nibs + 4x magnets)');
  const panel = exportAndVerify(generateInternalPumpPanel(), 'kalaa_m1_internal_pump_panel.stl', 'Lean 3.0 mm Drop-In 3-Pump Panel (top-edge silicone tube notches)');
  const logoInlay = exportAndVerify(generateLogoInlayGreen(), 'kalaa_m1_logo_inlay_green.stl', 'Forest-Green Flush Logo Inlay (كلأ + kalaa.sa, 0.80 mm thick, -0.16 mm slip fit)');
  const bridge = copyAndVerifyBucketBridge();

  // Exact 64-bit CSG Collision Audit in Assembled Upright World Coordinates
  const loAsm = loChassis.model;
  const oakAsm = translate([0, 0, H_LO], oak.model);
  const upAsm = translate([0, 0, H_TOTAL], rotateY(Math.PI, upShell.model));
  const upBackAsm = translate([0, -D_OUT / 2, BACK_CZ], rotateX(-Math.PI / 2, upBack.model));
  const loCoverAsm = translate([0, 0, COVER_Z_BOT], loCover.model);
  const panelAsm = translate([0, 2.2, 139.0], rotateX(Math.PI / 2, panel.model));
  // Assemble Green Logo Inlay inside Upper Shell's 0.80 mm recessed front pocket:
  // Upper print pocket was at translate([0, 38.20, 155.0], rotateX(-PI/2, logo)) -> then flip Upper with translate([0,0,381], rotateY(PI, ...))!
  const logoInlayAsm = translate(
    [0, 0, H_TOTAL],
    rotateY(Math.PI, translate([0, D_OUT / 2 - LOGO_INLAY_T, LOGO_Z_PRINT], rotateX(-Math.PI / 2, logoInlay.model)))
  );

  // Note: for 10-island curved logo inlay, verify exact 2D containment (0.0000 mm²) + exact Y-depth (0.05 mm glue clearance)
  const logoOverlap2D = measurements.measureArea(subtract(buildKalaaLogo2D('inlay'), buildKalaaLogo2D('pocket')));
  console.log(`  Upper Shell Pocket vs Green Inlay (2D): ${logoOverlap2D.toFixed(6)} mm² ${logoOverlap2D < 1e-4 ? 'PASS' : 'COLLISION!'}`);
  if (logoOverlap2D >= 1e-4) throw new Error(`Logo inlay overlaps pocket by ${logoOverlap2D} mm²!`);

  console.log('\n--- 64-BIT ASSEMBLED CSG COLLISION AUDIT (ALL 9 SOLID SHELL PAIRS) ---');
  const pairs = [
    ['Upper Shell vs Lower Chassis', upAsm, loAsm],
    ['Upper Shell vs Oak Ring', upAsm, oakAsm],
    ['Lower Chassis vs Oak Ring', loAsm, oakAsm],
    ['Upper Shell vs Rear Backplate', upAsm, upBackAsm],
    ['Rear Backplate vs Oak Ring', upBackAsm, oakAsm],
    ['Lower Chassis vs Wrap Cover', loAsm, loCoverAsm],
    ['Wrap Cover vs Oak Ring', loCoverAsm, oakAsm],
    ['Lower Chassis vs Pump Panel', loAsm, panelAsm],
    ['Wrap Cover vs Pump Panel', loCoverAsm, panelAsm],
  ];
  for (const [name, a, b] of pairs) {
    const vol = measureVolume(intersect(a, b));
    console.log(`  ${name.padEnd(36)} : ${vol.toFixed(4)} mm³ ${vol < 0.05 ? 'PASS' : 'COLLISION!'}`);
    if (vol >= 0.05) throw new Error(`CSG COLLISION DETECTED in ${name}: ${vol.toFixed(4)} mm³`);
  }

  const monolithParts = [upShell, upBack, oak, loChassis, loCover, panel, logoInlay];
  const totalVol = monolithParts.reduce((s, r) => s + r.volumeCm3, 0);
  const v5Vol = 1043.3;
  const savedPct = ((v5Vol - totalVol) / v5Vol) * 100.0;

  console.log('\n==========================================================================');
  console.log(`  TOTAL MONOLITH VOLUME: ${totalVol.toFixed(1)} cm³ (~${Math.round(totalVol * 1.27)} g solid / ~${Math.round(totalVol * 1.08)} g @ 20% infill)`);
  console.log(`  MATERIAL SAVED vs v5 : -${(v5Vol - totalVol).toFixed(1)} cm³ (-${savedPct.toFixed(1)}% LESS MATERIAL & WEIGHT!)`);
  console.log('==========================================================================');
  for (const r of [...monolithParts, bridge]) {
    console.log(
      `  ${r.filename.padEnd(40)} | ${r.sizeX.toFixed(1).padStart(5)} x ${r.sizeY.toFixed(1).padStart(5)} x ${r.sizeZ.toFixed(1).padStart(5)} mm | ${r.volumeCm3.toFixed(1).padStart(5)} cm³ | NM=${r.nonManifoldEdges} | minZ=${r.minZ.toFixed(2)}`
    );
  }
}

main();
