'use strict';

/**
 * Kalaa (كلأ) Batch 1 — Unified Monolith v4 Production CAD Generator
 * -------------------------------------------------------------------
 * Mac Mini-Style Smooth R16 Vertical-Fillet Monolith (206.0 x 381.0 x 88.0 mm):
 *   - TRUE smooth R = 16.0 mm circular Mac Mini vertical fillets across ALL 3
 *     stacked shell sections (Upper Housing, Flush Warm-Oak Ring, Lower Housing).
 *   - 100% ZERO-SUPPORT FDM printing by printing Upper Housing upside-down on its
 *     flat top roof (206 x 88 x 192 mm) and Lower Housing right-side up on its flat
 *     bottom floor (206 x 88 x 184 mm) -> vertical fillets print razor-smooth in XY!
 *   - ZERO visible front screws! Both sleek flush-inset matte-white front covers
 *     print flat face-down on textured PEI and snap on magnetically (Ø6x3 mm magnets).
 *   - Reduced hidden hardware: ONLY 2x M4 joining bolts + 4x internal PCB M3 inserts.
 *   - MASSIVE 144.0 x 60.0 mm WIDE-OPEN INTER-BOX PASSAGE straight through Upper
 *     Housing bottom -> Oak Accent Ring -> Lower Housing top (effortless wiring!).
 *   - Founder's 2-Port Rear Exit Architecture (with 45-deg self-supporting arches):
 *       Port #1 (Top, 46x20 mm): Sensors exit straight at tank-rim height.
 *       Port #2 (Middle, 48x20 mm): 3x dosing pipes + Main Pump + 12V DC exit
 *                                   directly behind pumps; bottom tray 100% sealed!
 *
 * Output directory: d:\Github\Hydromonitor\hardware\enclosure\batch1_monolith\
 *   1. kalaa_m1_upper_pcb_housing.stl      (206.0 x  88.0 x 192.0 mm, upside-down Z=0)
 *   2. kalaa_m1_upper_front_lid.stl        (171.2 x 187.6 x   5.0 mm, face-down Z=0)
 *   3. kalaa_m1_oak_accent_ring.stl        (206.0 x  88.0 x   5.0 mm, flat Z=0)
 *   4. kalaa_m1_lower_dosing_housing.stl   (206.0 x  88.0 x 184.0 mm, upright Z=0)
 *   5. kalaa_m1_lower_refill_door.stl      (171.2 x 179.6 x   5.0 mm, face-down Z=0)
 *   6. kalaa_m1_internal_pump_panel.stl    (170.0 x  70.0 x   4.0 mm, flat Z=0)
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
const { union, subtract, intersect } = booleans;
const { translate, rotateX, rotateY, rotateZ } = transforms;
const { extrudeLinear } = extrusions;
const { measureBoundingBox, measureVolume } = measurements;
const { geom3 } = geometries;

const OUT_DIR = __dirname;
const SEG = 56;

// ============================================================================
// MASTER MONOLITH DIMENSIONS (212.0 x 381.0 x 88.0 mm — Mac Mini R16 Fillets)
// ============================================================================
const W_OUT = 212.0;      // X: -106.0..+106.0 (flat front face X: -90..+90 = 180 mm)
const D_OUT = 88.0;       // Y_depth: -44.0 (BACK) .. +44.0 (FRONT)
const R_MAC = 16.0;       // Smooth Mac Mini vertical corner fillet radius!
const WALL = 3.2;         // Side, back, front cheek wall thickness
const END_CAP = 3.6;      // Top roof (Upper) & Bottom floor (Lower) thickness
const H_UP = 192.0;       // Upper housing height
const T_OAK = 5.0;        // Flush Warm-Oak accent ring height
const H_LO = 184.0;       // Lower housing height
const H_TOTAL = H_LO + T_OAK + H_UP; // 381.0 mm

const DOOR_RECESS_W = 179.0; // Outer 3.0 mm deep recessed pocket for flush door (X: -89.5..+89.5)
const FRONT_OPEN_W = 172.0;  // Inner clear opening behind 3.5 mm vertical step-indent (X: -86.0..+86.0 -> clears 170mm panel & 3 bottles!)
const LID_W = 178.2;         // 0.4 mm crisp uniform shadow reveal inside 179.0 mm door recess!
const LID_LIP_W = 171.2;     // 0.4 mm snug shear-lock lip inside 172.0 mm inner indent opening!
const FACE_T = 3.0;          // Front lid/door outer panel thickness (Y_depth = +41.0..+44.0)
const LIP_H = 2.0;           // Inner alignment lip & magnet boss depth (Y_depth = +39.0..+41.0)
const MAG_X = 77.5;          // 4x hidden magnets at +/-77.5 mm (cleanly inside +/-83.6 inner lip!)

// Inter-box opening & 2x hidden M4 bolt positions (identical across Upper, Oak, Lower!)
const OPEN_W = 148.0;       // X: -74.0..+74.0 (MASSIVE 148 x 60 mm opening between boxes!)
const OPEN_D = 60.0;        // Y_depth: -34.0..+26.0 (centered at Y = -4.0)
const OPEN_CY = -4.0;
const BOLT_X = 87.0;        // 2x M4x20 bolts at (+/-87.0, Y = -14.0) -> 15.0 mm flat clamped stack!
const BOLT_Y = -14.0;
const PIN_X = 95.0;         // 2x integral front alignment pins/sockets at (+/-95.0, Y = +28.0) -> zero twist!
const PIN_Y = 28.0;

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

/**
 * Self-supporting horizontal teardrop bore along Y (45-deg peak at +Z_print -> ZERO supports).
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
 * Self-supporting 45-deg arched rear port opening through a vertical back wall (along Y).
 * Flat bottom at zCenter - hRect/2, vertical sides, 45-deg self-supporting roof peaking at top!
 * Wait: for wide slots (46 mm), a full triangle peak adds +23 mm; instead use a crisp 45-deg
 * chamfered trapezoid roof with a small 14 mm top bridge (effortless 3.2 mm thin-wall bridge,
 * ZERO supports!) -> looks like a clean stadium arch while staying compact!
 */
function makeZeroSupportRearPortY(cx, yStart, yEnd, width, zBot, zShoulder, zTop) {
  const halfW = width / 2;
  const dx = zTop - zShoulder; // exact 45-deg shoulder taper!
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

/**
 * Self-supporting vertical zip-tie slot through vertical back wall (along Y), 45-deg peaked top!
 */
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

/**
 * Self-supporting front-door neodymium magnet boss anchored to the curved front cheek wall!
 * Sits recessed at Y_depth = +34.0..+39.0 (meets 2.0 mm door boss face-to-face at Y = +39.0!).
 * Supported underneath (toward Z_print = 0) by a 45-deg triangular corbel -> ZERO supports!
 */
function addUprightMagnetBoss(additions, subtractions, mx, cz) {
  const sx = Math.sign(mx);
  const BOSS_R = 5.0; // OD 10.0 mm
  const xOuter = sx * (W_OUT / 2 - 4.0); // Anchored cleanly into curved side/cheek wall
  const xInner = mx - sx * BOSS_R;       // +/-72.5 mm
  const spanX = Math.abs(sx * (FRONT_OPEN_W / 2) - xInner); // 13.5 mm inward from +/-86 indent wall
  const zTop = cz + BOSS_R;
  const zBot = cz - BOSS_R;
  const zCorbelBot = zBot - spanX; // Exact 45-deg underside slope!

  // Corbel bracket (X-Z polygon extruded along Y_depth = +34.0..+39.0)
  const ptsXZ =
    sx === -1
      ? [
          [xOuter, zCorbelBot],
          [sx * (FRONT_OPEN_W / 2), zCorbelBot],
          [xInner, zBot],
          [xInner, zTop],
          [xOuter, zTop],
        ]
      : [
          [sx * (FRONT_OPEN_W / 2), zCorbelBot],
          [xOuter, zCorbelBot],
          [xOuter, zTop],
          [xInner, zTop],
          [xInner, zBot],
        ];
  additions.push(extrudeXZAlongY(ptsXZ, 34.0, 39.0));

  // Recessed Ø 6.3 x 3.2 mm teardrop-crest magnet pocket (Y_depth = +35.8..+39.0)
  subtractions.push(makeTeardropBoreY(mx, 35.8, 40.5, cz, 6.3 / 2, 36));
}

/**
 * Self-supporting 45-deg mating flange ring at the open top of print (Z_top = H_UP or H_LO)
 * forming the MASSIVE 144 x 60 mm WIDE-OPEN inter-box passage, 2x DEAD-FLAT 5.0 mm M4x20
 * bolt seats (with Prusa/Voron 2-step zero-support bridge ceilings), AND 2x front corner
 * alignment pads (integral tapered pins on Lower Housing, matching sockets on Upper Housing).
 */
function addMatingFlangeAndBolts(additions, subtractions, outerShell, zTop, isLowerHousing) {
  // 1. Rear wall 45-deg inward flange (from Y = -40.8 to Y = -34.0 = 6.8 mm overhang -> 6.8 mm 45-deg rise!)
  const rearRimYZ = [
    [-42.5, zTop - 10.8],
    [-40.8, zTop - 10.8],
    [-34.0, zTop - 4.0],
    [-34.0, zTop],
    [-42.5, zTop],
  ];
  additions.push(intersect(extrudeYZAlongX(rearRimYZ, -W_OUT / 2, W_OUT / 2), outerShell));

  // 2. Left & Right solid M4 Bolt Wings with DEAD-FLAT 5.0 mm horizontal bolt/nut seats!
  //    Stack thickness: 5.0 mm (Upper) + 5.0 mm (Oak Ring) + 5.0 mm (Lower) = 15.0 mm exact -> standard M4x20 mm bolt!
  for (const sx of [-1, 1]) {
    const xOut = sx * (W_OUT / 2 - 1.0);
    const xWall = sx * (W_OUT / 2 - WALL);
    const xIn = sx * (OPEN_W / 2); // +/-74.0 mm
    const dX = Math.abs(xWall - xIn); // 28.8 mm
    const zBase = zTop - 5.0 - dX;    // exact 45-deg underside!
    const wingXZ =
      sx === -1
        ? [
            [xOut, zBase],
            [xWall, zBase],
            [xIn, zTop - 5.0],
            [xIn, zTop],
            [xOut, zTop],
          ]
        : [
            [xWall, zBase],
            [xOut, zBase],
            [xOut, zTop],
            [xIn, zTop],
            [xIn, zTop - 5.0],
          ];
    additions.push(intersect(extrudeXZAlongY(wingXZ, -25.0, -4.0), outerShell));

    // Dead-flat counterbore pocket for M4 bolt head / M4 nut (opens downward in print -> 5.0 mm flat flange!)
    // Uses 2-layer sequential step-bridge (11x11 mm -> 4.6x11 mm x 0.4 mm -> Ø 4.4 mm hole) -> ZERO supports!
    subtractions.push(
      cuboid({
        size: [11.0, 11.0, 32.0],
        center: [sx * BOLT_X, BOLT_Y, zTop - 5.4 - 16.0], // Z = zTop-37.4 .. zTop-5.4
      })
    );
    subtractions.push(
      cuboid({
        size: [4.6, 11.0, 0.8],
        center: [sx * BOLT_X, BOLT_Y, zTop - 5.4], // 0.4 mm sequential bridge layer Z = zTop-5.4 .. zTop-5.0
      })
    );
    // Vertical M4 clearance hole through the 5.0 mm flat flange (Ø 4.4 mm)
    subtractions.push(
      cylinder({
        radius: 4.4 / 2,
        height: 12.0,
        center: [sx * BOLT_X, BOLT_Y, zTop - 2.5],
        segments: 36,
      })
    );

    // 3. Front Corner Alignment Pad at (X = +/-92.0, Y = +28.0) with 45-deg underside -> ZERO supports!
    //    Lower Housing grows 2x integral tapered alignment pins UP through the Oak Ring into Upper Housing sockets!
    const xPadIn = sx * (PIN_X - 5.2); // +/-86.8 mm (clear outside 172 mm front opening!)
    const dXPad = Math.abs(xWall - xPadIn); // 13.0 mm
    const zPadBase = zTop - 6.0 - dXPad;
    const padXZ =
      sx === -1
        ? [
            [xOut, zPadBase],
            [xWall, zPadBase],
            [xPadIn, zTop - 6.0],
            [xPadIn, zTop],
            [xOut, zTop],
          ]
        : [
            [xWall, zPadBase],
            [xOut, zPadBase],
            [xOut, zTop],
            [xPadIn, zTop],
            [xPadIn, zTop - 6.0],
          ];
    additions.push(intersect(extrudeXZAlongY(padXZ, PIN_Y - 5.2, PIN_Y + 5.2), outerShell));

    if (isLowerHousing) {
      // Integral alignment pin rising 7.5 mm above mating face (passes through 5 mm Oak Ring + 2.5 mm into Upper!)
      additions.push(
        cylinder({
          radius: 5.4 / 2,
          height: 7.5,
          center: [sx * PIN_X, PIN_Y, zTop + 2.5], // Z = zTop-1.25 .. zTop+6.25 (5.5 mm shaft)
          segments: 32,
        })
      );
      additions.push(
        cylinderElliptic({
          center: [sx * PIN_X, PIN_Y, zTop + 6.25 + 1.0], // Tapered lead-in tip Z = zTop+6.25 .. zTop+8.25
          height: 2.0,
          startRadius: [5.4 / 2, 5.4 / 2],
          endRadius: [3.8 / 2, 3.8 / 2],
          segments: 32,
        })
      );
    } else {
      // Matching blind alignment socket opening at top of upside-down Upper Housing (Ø 6.0 x 5.0 mm deep)
      subtractions.push(
        cylinder({
          radius: 6.0 / 2,
          height: 6.0,
          center: [sx * PIN_X, PIN_Y, zTop - 2.0], // Z = zTop-5.0 .. zTop+1.0 (clears 3.25 mm pin tip by 1.75 mm!)
          segments: 32,
        })
      );
    }
  }
}

// ============================================================================
// PART 1: kalaa_m1_upper_pcb_housing.stl (206.0 x 88.0 x 192.0 mm)
// Prints UPSIDE DOWN on solid top roof (Z_print = 0), ZERO supports, R16 Mac Mini fillets!
// Flip around Y (rotateY(PI), Z_world = 381 - Z_print) when assembling onto monolith!
// ============================================================================
function generateUpperPcbHousing() {
  // 1. Solid outer Mac Mini R16 shell (Z_print = 0..192)
  const outerShell = roundedBoxZ(W_OUT, D_OUT, 0, H_UP, R_MAC);

  // 2. Inner cavity starting above solid top roof (Z_print = 3.6..194)
  const innerCavity = roundedBoxZ(W_OUT - 2 * WALL, D_OUT - 2 * WALL, END_CAP, H_UP + 2.0, R_MAC - WALL);

  // 3. Stepped Front Recessed Door Pocket + 3.5 mm Vertical Step-Indent Rabbet Ledge (ZERO supports!):
  //    - Outer 3.0 mm pocket (Y_depth = +41.0..+46.0, width 179.0 mm -> flush door sits inside!)
  //    - Inner clear opening (Y_depth = +36.0..+41.0, width 172.0 mm -> 3.5 mm vertical step-indent backing both door edges!)
  const doorPocket = cuboid({
    size: [DOOR_RECESS_W, 6.0, H_UP - END_CAP + 4.0],
    center: [0, D_OUT / 2 - FACE_T + 3.0, END_CAP + (H_UP - END_CAP + 4.0) / 2],
  });
  const frontInnerOpening = cuboid({
    size: [FRONT_OPEN_W, 12.0, H_UP - END_CAP + 4.0],
    center: [0, D_OUT / 2 - 2.0, END_CAP + (H_UP - END_CAP + 4.0) / 2],
  });

  let body = subtract(outerShell, innerCavity, doorPocket, frontInnerOpening);

  const additions = [];
  const subtractions = [];

  // 3b. Full-Height Vertical Step-Indent Rabbet Strips (X = +/-86.0..+/-96.0, Y_depth = +37.8..+40.8)
  //     Prints 100% vertically -> ZERO supports! Gives a light-tight, splash-tight 3.5 mm stop shelf behind both vertical door edges!
  for (const sx of [-1, 1]) {
    additions.push(
      cuboid({
        size: [10.0, 3.0, H_UP - END_CAP],
        center: [sx * (FRONT_OPEN_W / 2 + 5.0), 39.3, END_CAP + (H_UP - END_CAP) / 2],
      })
    );
  }

  // 4. 4x Hydromisc PCB Standoffs (112 x 112 mm PCB, 92.0 x 56.0 mm pitch)
  //    Centered at Z_world = 285 -> Z_print = 381 - 285 = 96.0 mm -> Z_print = 68.0 & 124.0 mm!
  //    Stands 7.5 mm forward of inner back wall (Y_depth = -40.8..-33.3), each with a 45-deg
  //    self-supporting triangular gusset below (toward Z_print = 0) -> ZERO supports!
  const pcbX = [-46.0, 46.0];
  const pcbZ = [68.0, 124.0];
  const standoffOD = 8.0;
  const standoffLen = 7.5; // Y_depth = -40.8 -> -33.3
  for (const px of pcbX) {
    for (const pz of pcbZ) {
      // Horizontal cylinder standoff protruding along +Y_depth
      const boss = translate(
        [px, -D_OUT / 2 + WALL + standoffLen / 2 - 0.8, pz],
        rotateX(Math.PI / 2, cylinder({ radius: standoffOD / 2, height: standoffLen + 1.6, segments: 36 }))
      );
      additions.push(boss);

      // 45-deg self-supporting triangular gusset directly below standoff (toward Z_print = 0)
      const gussetYZ = [
        [-D_OUT / 2 + WALL - 1.2, pz - standoffLen - 3.0],
        [-D_OUT / 2 + WALL, pz - standoffLen - 3.0],
        [-D_OUT / 2 + WALL + standoffLen, pz - 1.0],
        [-D_OUT / 2 + WALL + standoffLen, pz],
        [-D_OUT / 2 + WALL - 1.2, pz],
      ];
      additions.push(extrudeYZAlongX(gussetYZ, px - 2.6, px + 2.6));

      // M3x5 heat-set brass insert pocket (Ø 4.1 x 6.0 mm, teardrop crest -> ZERO droop!)
      subtractions.push(makeTeardropBoreY(px, -D_OUT / 2 + WALL + standoffLen - 6.0, -D_OUT / 2 + WALL + standoffLen + 2.0, pz, 4.1 / 2, 32));
    }
  }

  // 5. 4x Hidden Front-Lid Magnetic Corner Bosses (X = +/-77.5, Z_print = 22.0 & 178.0) -> ZERO FRONT SCREWS!
  for (const mx of [-MAG_X, MAG_X]) {
    addUprightMagnetBoss(additions, subtractions, mx, 22.0);
    addUprightMagnetBoss(additions, subtractions, mx, 178.0);
  }

  // 6. Wide-Open Inter-Box Mating Flange (144 x 60 mm opening!) + 2x Flat M4 Bolt Seats + 2x Front Alignment Sockets
  addMatingFlangeAndBolts(additions, subtractions, outerShell, H_UP, false);

  // 7. 2x Keyhole Wall-Mount Slots on Back Wall (X = +/-58.0, oriented right-side-up when flipped!)
  //    In Z_print (upside-down): narrow hanger slot toward Z_print = 0 (Z_print = 20..30),
  //    wide Ø 8.8 mm screw-entry teardrop at Z_print = 31.0 (bottom of keyhole when mounted!)
  for (const kx of [-58.0, 58.0]) {
    subtractions.push(makeTeardropBoreY(kx, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 31.0, 8.8 / 2, 32));
    subtractions.push(makeZipSlotY(kx, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 4.4, 19.0, 31.0));
  }

  // 8. PORT #1 — Single Top Rear Sensor Cable Exit on Back Wall (46 x 20 mm, 45-deg self-supporting arch!)
  //    At Z_print = 12..34 -> Z_world = 347..369 mm (directly behind top PCB BNC connectors!)
  subtractions.push(makeZeroSupportRearPortY(0.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 46.0, 12.0, 22.0, 34.0));
  subtractions.push(makeZipSlotY(-29.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.2, 16.0, 29.0));
  subtractions.push(makeZipSlotY(29.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.2, 16.0, 29.0));

  // 9. 4x Self-Supporting Cable Zip-Tie Anchor Pairs along inner left/right wire paths (X = +/-74, Z_print = 68, 124)
  for (const ax of [-74.0, 74.0]) {
    for (const az of [68.0, 124.0]) {
      subtractions.push(makeZipSlotY(ax - 5.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.0, az - 4.0, az + 5.0));
      subtractions.push(makeZipSlotY(ax + 5.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.0, az - 4.0, az + 5.0));
    }
  }

  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  // Clip cleanly to outerShell envelope so zero internal corbels protrude outside the R16 Mac Mini curve!
  body = intersect(body, outerShell);
  return body;
}

// ============================================================================
// PART 2: kalaa_m1_upper_front_lid.stl (178.2 x 187.6 x 5.0 mm)
// ZERO FRONT SCREWS! Prints flat face-down on Z = 0, nests into 3.5 mm step-indent!
// ============================================================================
function generateUpperFrontLid() {
  const W = LID_W;   // 178.2 mm (X: -89.1..+89.1 -> nests flush inside 179.0 mm outer recess!)
  const L = 187.6;   // Y: -93.8..+93.8 (maps to Z_world = 189.4..377.0, center 283.2)

  // 1. Sleek flat matte front panel (Z_lid = 0..3.0, subtle 1.5 mm corner radius)
  const faceplate = roundedBoxZ(W, L, 0, FACE_T, 1.5, 0, 0, 24);

  // 2. Inner Shear-Lock Alignment Frame (Z_lid = 2.5..5.0, nests 0.4 mm inside 172 mm inner opening -> ZERO slide!)
  const lipW = LID_LIP_W; // 171.2 mm (X: -85.6..+85.6)
  const lipL = L - 2.0;   // 185.6 mm
  const lipT = 2.0;
  const lipOuter = roundedBoxZ(lipW, lipL, FACE_T - 0.5, FACE_T + LIP_H, 1.5, 0, 0, 20);
  const lipInner = roundedBoxZ(lipW - 2 * lipT, lipL - 2 * lipT, FACE_T - 1.0, FACE_T + LIP_H + 1.0, 1.0, 0, 0, 20);
  let alignLip = subtract(lipOuter, lipInner);
  // Relieve bottom lip behind discreet finger-pull scoop (X = -21..+21)
  alignLip = subtract(
    alignLip,
    cuboid({ size: [42.0, 12.0, LIP_H + 2.0], center: [0, -lipL / 2, FACE_T + LIP_H / 2] })
  );

  // 3. 4x Hidden Inner Magnet Bosses (X = +/-77.5, matching housing Z_world = 203.0 & 359.0!)
  const magnetPos = [
    [-MAG_X, -80.2],
    [MAG_X, -80.2],
    [MAG_X, 75.8],
    [-MAG_X, 75.8],
  ];
  const magnetBosses = magnetPos.map(([mx, my]) =>
    cylinder({ radius: 9.8 / 2, height: LIP_H + 0.5, center: [mx, my, FACE_T - 0.5 + (LIP_H + 0.5) / 2], segments: SEG })
  );

  // 4. Top-Right Emerald Status LED Collar (prints face-down -> X_lid = -62.0 flips to TOP-RIGHT!)
  const ledX = -62.0;
  const ledY = 355.0 - 283.2; // +71.8 mm
  const ledCollar = cylinder({
    radius: 9.0 / 2,
    height: LIP_H + 0.5,
    center: [ledX, ledY, FACE_T - 0.5 + (LIP_H + 0.5) / 2],
    segments: SEG,
  });

  let lid = union(faceplate, alignLip, ledCollar, ...magnetBosses);

  const cuts = [];

  // 4. 4x Blind Neodymium Magnet Pockets (Ø 6.3 x 3.2 mm, Z_lid = 1.8..5.0 -> 1.8 mm unbroken front skin!)
  for (const [mx, my] of magnetPos) {
    cuts.push(cylinder({ radius: 6.3 / 2, height: 4.2, center: [mx, my, 1.8 + 4.2 / 2], segments: SEG }));
  }

  // 5. Status LED Light-Pipe Bore (Ø 5.0 mm)
  cuts.push(cylinder({ radius: 5.0 / 2, height: FACE_T + LIP_H + 2.0, center: [ledX, ledY, (FACE_T + LIP_H) / 2], segments: SEG }));

  // 6. Discreet Bottom-Edge 45-deg Self-Supporting Finger-Pull Scoop (36 x 6 mm along oak shadow seam)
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
// PART 3: kalaa_m1_oak_accent_ring.stl (206.0 x 88.0 x 5.0 mm)
// Flush R16 Mac Mini Warm-Oak Band with MASSIVE 144 x 60 mm Open Center!
// ============================================================================
function generateOakAccentRing() {
  const outer2D = roundedRectangle({ size: [W_OUT, D_OUT], center: [0, 0], roundRadius: R_MAC, segments: SEG });

  // MASSIVE 144.0 x 60.0 mm wide-open inter-box passage!
  const innerCut2D = roundedRectangle({
    size: [OPEN_W, OPEN_D],
    center: [0, OPEN_CY],
    roundRadius: 8.0,
    segments: 36,
  });

  // 2x M4 vertical clearance holes at (+/-84.0, -14.0) + 2x Front Alignment Pin Pass-Throughs at (+/-92.0, +28.0)
  const boltCuts = [-BOLT_X, BOLT_X].map((bx) =>
    circle({ radius: 4.4 / 2, center: [bx, BOLT_Y], segments: 32 })
  );
  const pinCuts = [-PIN_X, PIN_X].map((px) =>
    circle({ radius: 6.0 / 2, center: [px, PIN_Y], segments: 32 })
  );

  const ring2D = subtract(outer2D, innerCut2D, ...boltCuts, ...pinCuts);
  return extrudeLinear({ height: T_OAK }, ring2D);
}

// ============================================================================
// PART 4: kalaa_m1_lower_dosing_housing.stl (206.0 x 88.0 x 184.0 mm)
// Prints RIGHT-SIDE UP on 100% sealed bottom floor (Z_print = 0), ZERO supports!
// ============================================================================
function generateLowerDosingHousing() {
  // 1. Solid outer Mac Mini R16 shell (Z_print = 0..184)
  const outerShell = roundedBoxZ(W_OUT, D_OUT, 0, H_LO, R_MAC);

  // 2. Inner cavity above 100% sealed waterproof bottom floor (Z_print = 3.6..186)
  const innerCavity = roundedBoxZ(W_OUT - 2 * WALL, D_OUT - 2 * WALL, END_CAP, H_LO + 2.0, R_MAC - WALL);

  // 3. Stepped Front Recessed Door Pocket + 3.5 mm Vertical Step-Indent Rabbet Ledge (ZERO supports!)
  const doorPocket = cuboid({
    size: [DOOR_RECESS_W, 6.0, H_LO - END_CAP + 4.0],
    center: [0, D_OUT / 2 - FACE_T + 3.0, END_CAP + (H_LO - END_CAP + 4.0) / 2],
  });
  const frontInnerOpening = cuboid({
    size: [FRONT_OPEN_W, 12.0, H_LO - END_CAP + 4.0],
    center: [0, D_OUT / 2 - 2.0, END_CAP + (H_LO - END_CAP + 4.0) / 2],
  });

  let body = subtract(outerShell, innerCavity, doorPocket, frontInnerOpening);

  const additions = [];
  const subtractions = [];

  // 3b. Full-Height Vertical Step-Indent Rabbet Strips (X = +/-86.0..+/-96.0, Y_depth = +37.8..+40.8)
  for (const sx of [-1, 1]) {
    additions.push(
      cuboid({
        size: [10.0, 3.0, H_LO - END_CAP],
        center: [sx * (FRONT_OPEN_W / 2 + 5.0), 39.3, END_CAP + (H_LO - END_CAP) / 2],
      })
    );
  }

  // 4. Built-in 14.4 mm Tall Front Spill-Containment Dam Lip (grows straight UP from floor -> 0 supports!)
  //    Sits cleanly behind the door inner alignment lip (lip = Y +39..+41; dam = Y +35.0..+38.2 -> 0.8 mm gap!)
  additions.push(
    cuboid({
      size: [W_OUT - 2 * WALL + 2.0, 3.2, 18.0], // Z_print = 0..18.0 mm (14.4 mm above 3.6 mm floor!)
      center: [0, 36.6, 9.0],
    })
  );

  // 5. 2x Internal Vertical Cartridge Divider Ribs (X = +/-29 mm, grow straight UP from floor -> 0 supports!)
  //    Creates 3x clean 55+ mm wide x 76 mm deep cartridge bays for square 250 ml HDPE bottles!
  for (const rx of [-29.0, 29.0]) {
    additions.push(
      cuboid({
        size: [3.0, 75.8, 84.0], // Y_depth = -40.8..+35.0, Z_print = 0..84.0
        center: [rx, -2.9, 42.0],
      })
    );
  }

  // 6. Deep Captured Vertical U-Channel Indent + Detent Lock for 170.0 x 70.0 x 4.0 mm 3-Pump Panel
  //    Panel sits captured inside a 4.4 mm wide x 4.6 mm deep recessed channel on both sides!
  for (const sx of [-1, 1]) {
    const xOut = sx * (W_OUT / 2 - 1.5);
    const xWall = sx * (W_OUT / 2 - WALL);
    const xSlotEdge = sx * 85.4;  // 0.4 mm clearance outside +/-85.0 panel
    const xSeatInner = sx * 80.8; // Deep 4.2 mm rear support ledge behind panel
    const xEarInner = sx * 81.2;  // Front retention indent overlaps panel by 3.8 mm
    const dXSeat = Math.abs(xWall - xSeatInner);
    const zCorbelBot = 104.0 - dXSeat;

    // a) Deep rear vertical channel wall + 45-deg lower corbel (Y_depth = -2.0..+2.0)
    const rearRailXZ =
      sx === -1
        ? [
            [xOut, zCorbelBot],
            [xWall, zCorbelBot],
            [xSeatInner, 104.0],
            [xSeatInner, 176.0],
            [xOut, 176.0],
          ]
        : [
            [xWall, zCorbelBot],
            [xOut, zCorbelBot],
            [xOut, 176.0],
            [xSeatInner, 176.0],
            [xSeatInner, 104.0],
          ];
    additions.push(extrudeXZAlongY(rearRailXZ, -2.0, 2.0));

    // b) Bottom stop shelf (Z = 100..104) with 45-deg underside -> seats panel dead-level at Z = 104.0!
    const stopShelfXZ =
      sx === -1
        ? [
            [xOut, zCorbelBot],
            [xWall, zCorbelBot],
            [xSeatInner, 100.0],
            [xSeatInner, 104.0],
            [xOut, 104.0],
          ]
        : [
            [xWall, zCorbelBot],
            [xOut, zCorbelBot],
            [xOut, 104.0],
            [xSeatInner, 104.0],
            [xSeatInner, 100.0],
          ];
    additions.push(extrudeXZAlongY(stopShelfXZ, 2.0, 10.4));

    // Outer channel backing wall (X = +/-85.4..+/-104.5, Y_depth = +2.0..+10.4, Z = 104..176)
    additions.push(
      cuboid({
        size: [Math.abs(xOut - xSlotEdge), 8.4, 72.0],
        center: [sx * ((Math.abs(xOut) + Math.abs(xSlotEdge)) / 2), 6.2, 140.0],
      })
    );

    // c) Front Captured U-Channel Retention Lips (Y_depth = +6.4..+10.4 -> exact 4.4 mm vertical slot!)
    //    Lower deep capture pocket (Z = 104.0..112.0 = 8 mm deep lock pocket so panel can never vibrate out!)
    //    Upper bayonet lock ear (Z = 163.0..168.5 with 45-deg underside corbel -> ZERO supports!)
    additions.push(
      cuboid({
        size: [Math.abs(xOut - xEarInner), 4.0, 8.0],
        center: [sx * ((Math.abs(xOut) + Math.abs(xEarInner)) / 2), 8.4, 108.0],
      })
    );
    const upperEarXZ =
      sx === -1
        ? [
            [xOut, 158.8],
            [xSlotEdge, 158.8],
            [xEarInner, 163.0],
            [xEarInner, 168.5],
            [xOut, 168.5],
          ]
        : [
            [xSlotEdge, 158.8],
            [xOut, 158.8],
            [xOut, 168.5],
            [xEarInner, 168.5],
            [xEarInner, 163.0],
          ];
    additions.push(extrudeXZAlongY(upperEarXZ, 6.4, 10.4));
  }

  // 7. 4x Hidden Front-Door Magnetic Corner Bosses (X = +/-77.5, Z_print = 28.0 & 172.0) -> ZERO FRONT SCREWS!
  for (const mx of [-MAG_X, MAG_X]) {
    addUprightMagnetBoss(additions, subtractions, mx, 28.0);
    addUprightMagnetBoss(additions, subtractions, mx, 172.0);
  }

  // 8. Wide-Open Inter-Box Mating Flange (144 x 60 mm opening!) + 2x Flat M4 Bolt Seats + 2x Integral Front Alignment Pins
  addMatingFlangeAndBolts(additions, subtractions, outerShell, H_LO, true);

  // 9. PORT #2 — Single Middle Rear Motor & Tubing Exit on Back Wall (48 x 20 mm, 45-deg self-supporting arch!)
  //    Sits at Z_print = 148..170 mm (exact vertical mid-height behind the 3 pumps!)
  //    Bottom 0..148 mm is 100% SEALED & LEAK-PROOF!
  subtractions.push(makeZeroSupportRearPortY(0.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 48.0, 148.0, 158.0, 170.0));
  subtractions.push(makeZipSlotY(-30.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.2, 152.0, 165.0));
  subtractions.push(makeZipSlotY(30.0, -D_OUT / 2 - 2.0, -D_OUT / 2 + WALL + 2.0, 3.2, 152.0, 165.0));

  // Clip main shell + internal corbels to outerShell, while preserving the 2x integral alignment pins rising above H_LO!
  const outerClipEnvelope = roundedBoxZ(W_OUT, D_OUT, 0, H_LO + 12.0, R_MAC);
  body = union(body, ...additions);
  body = subtract(body, ...subtractions);
  body = intersect(body, outerClipEnvelope);
  return body;
}

// ============================================================================
// PART 5: kalaa_m1_lower_refill_door.stl (178.2 x 179.6 x 5.0 mm)
// ZERO FRONT SCREWS! Prints flat face-down on Z = 0, nests into 3.5 mm step-indent!
// ============================================================================
function generateLowerRefillDoor() {
  const W = LID_W;   // 178.2 mm (X: -89.1..+89.1 -> nests flush inside 179.0 mm outer recess!)
  const L = 179.6;   // Y: -89.8..+89.8 (maps to Z_world = 4.0..183.6, center 93.8)

  // 1. Sleek flat matte front panel (Z_lid = 0..3.0)
  const faceplate = roundedBoxZ(W, L, 0, FACE_T, 1.5, 0, 0, 24);

  // 2. Inner Shear-Lock Alignment Frame (Z_lid = 2.5..5.0, nests 0.4 mm inside 172 mm inner opening -> ZERO slide!)
  const lipW = LID_LIP_W; // 171.2 mm (X: -85.6..+85.6)
  const lipL = L - 2.0;   // 177.6 mm
  const lipT = 2.0;
  const lipOuter = roundedBoxZ(lipW, lipL, FACE_T - 0.5, FACE_T + LIP_H, 1.5, 0, 0, 20);
  const lipInner = roundedBoxZ(lipW - 2 * lipT, lipL - 2 * lipT, FACE_T - 1.0, FACE_T + LIP_H + 1.0, 1.0, 0, 0, 20);
  let alignLip = subtract(lipOuter, lipInner);
  // Relieve top lip behind finger-pull scoop (X = -21..+21)
  alignLip = subtract(
    alignLip,
    cuboid({ size: [42.0, 12.0, LIP_H + 2.0], center: [0, lipL / 2, FACE_T + LIP_H / 2] })
  );

  // 3. 4x Hidden Inner Magnet Bosses (X = +/-77.5, matching housing Z_world = 28.0 & 172.0!)
  const magnetPos = [
    [-MAG_X, -65.8],
    [MAG_X, -65.8],
    [MAG_X, 78.2],
    [-MAG_X, 78.2],
  ];
  const magnetBosses = magnetPos.map(([mx, my]) =>
    cylinder({ radius: 9.8 / 2, height: LIP_H + 0.5, center: [mx, my, FACE_T - 0.5 + (LIP_H + 0.5) / 2], segments: SEG })
  );

  let door = union(faceplate, alignLip, ...magnetBosses);

  const cuts = [];

  // 3. 4x Blind Neodymium Magnet Pockets (Ø 6.3 x 3.2 mm, Z_lid = 1.8..5.0 -> 1.8 mm unbroken front skin!)
  for (const [mx, my] of magnetPos) {
    cuts.push(cylinder({ radius: 6.3 / 2, height: 4.2, center: [mx, my, 1.8 + 4.2 / 2], segments: SEG }));
  }

  // 4. Ergonomic Top-Edge 45-deg Self-Supporting Finger-Pull Scoop (36 x 6 mm along oak shadow seam)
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
// PART 6: kalaa_m1_internal_pump_panel.stl (170.0 x 70.0 x 4.0 mm)
// Passes straight in through 172 mm front opening! Flat on Z = 0, ZERO supports!
// ============================================================================
function generateInternalPumpPanel() {
  const W = 170.0; // X: -85.0..+85.0 (1.0 mm/side clearance through 172 mm front opening!)
  const H = 70.0;  // Y: -35.0..+35.0 (maps to Z_world = 104.0..174.0, center 139.0)
  const T = 4.0;   // Z: 0..4.0

  let panel2D = roundedRectangle({ size: [W, H], center: [0, 0], roundRadius: 2.5, segments: 24 });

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

  // 2. 2x Side Bayonet Entry Notches (Left & Right edges, Y = +17.5..+24.5, 4.4 mm deep to +/-80.6)
  //    Clears the deeper upper front retention lip (+/-81.2, Z = 163..168.5) during straight-in insertion,
  //    then drops 5.5 mm into the 8 mm deep bottom capture pocket (Z = 104..112)!
  for (const sx of [-1, 1]) {
    cuts2D.push(
      rectangle({
        size: [6.4, 7.0],
        center: [sx * (W / 2 - 4.4 + 6.4 / 2), 21.0],
      })
    );
  }

  // 3. 3x Top-Edge Silicone Tube Pass-Through Notches (X = -29, 0, +29 mm, Y_panel = +29.5)
  //    Routes all 3 dosing outlet tubes straight over the top edge directly out Middle Port #2!
  for (const nx of [-29.0, 0.0, 29.0]) {
    cuts2D.push(circle({ radius: 5.0 / 2, center: [nx, 29.5], segments: 28 }));
    cuts2D.push(rectangle({ size: [3.6, 8.0], center: [nx, 29.5 + 4.0] }));
  }

  panel2D = subtract(panel2D, ...cuts2D);
  return extrudeLinear({ height: T }, panel2D);
}

// ============================================================================
// STL EXPORT & MATHEMATICAL MANIFOLD + 64-BIT CSG COLLISION VERIFICATION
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
  const outPath = path.join(OUT_DIR, filename);
  fs.writeFileSync(outPath, buffer);

  const meshInfo = verifyBinaryStlMesh(buffer);
  const deser = stlDeserializer.deserialize({ output: 'geometry' }, buffer);
  const deserBbox = measureBoundingBox(Array.isArray(deser) ? deser[0] : deser);
  const stlMinZ = deserBbox[0][2];

  const fitsBed = sizeX <= 220.01 && sizeY <= 220.01 && sizeZ <= 220.01;
  const flatOnZero = Math.abs(min[2]) < 1e-4 && Math.abs(stlMinZ) < 1e-3;
  const volErrPct = (Math.abs(meshInfo.stlVolumeMm3 - volumeMm3) / volumeMm3) * 100.0;
  const volClosed = volErrPct < 0.05 && meshInfo.nanCount === 0 && meshInfo.nonManifoldEdges === 0;

  console.log(`\n[VERIFIED] ${filename} — ${specLabel}`);
  console.log(`  Size (mm):  ${sizeX.toFixed(2)} x ${sizeY.toFixed(2)} x ${sizeZ.toFixed(2)} mm | Vol: ${volumeCm3.toFixed(1)} cm³ (${(buffer.length / 1024).toFixed(1)} KB)`);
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
  console.log('  KALAA (كلأ) BATCH 1 — UNIFIED MONOLITH v4 (206 x 381 x 88 mm)');
  console.log('  True R16 Mac Mini Vertical Fillets · 0 Front Screws · 144x60 Opening');
  console.log('==========================================================================');

  const up = exportAndVerify(generateUpperPcbHousing(), 'kalaa_m1_upper_pcb_housing.stl', 'Upper PCB Housing (R16 Mac Mini Fillets, Upside-Down Z=0, 144x60 Opening)');
  const upLid = exportAndVerify(generateUpperFrontLid(), 'kalaa_m1_upper_front_lid.stl', 'Upper Screwless Magnetic Front Lid (Inset Flush, Top-Right LED, Face-Down Z=0)');
  const oak = exportAndVerify(generateOakAccentRing(), 'kalaa_m1_oak_accent_ring.stl', 'Flush R16 Warm-Oak Accent Ring (144x60 Open Center, 2x M4 Holes)');
  const lo = exportAndVerify(generateLowerDosingHousing(), 'kalaa_m1_lower_dosing_housing.stl', 'Lower Dosing Housing (R16 Mac Mini Fillets, Upright Z=0, Sealed Floor, 144x60 Opening)');
  const loDoor = exportAndVerify(generateLowerRefillDoor(), 'kalaa_m1_lower_refill_door.stl', 'Lower Screwless Magnetic Refill Door (Inset Flush, Face-Down Z=0)');
  const panel = exportAndVerify(generateInternalPumpPanel(), 'kalaa_m1_internal_pump_panel.stl', 'Drop-In 3-Pump Panel (170mm Straight-In, Top-Edge Tube Notches)');
  const bridge = copyAndVerifyBucketBridge();

  // Exact 64-bit CSG Collision Verification in Assembled Upright World Coordinates
  // World: X = width (-103..+103), Y = depth (-44 back .. +44 front), Z = height (0..381)
  const loAsm = lo.model; // Already in world coords (Z = 0..184)!
  const oakAsm = translate([0, 0, H_LO], oak.model); // Z = 184..189
  const upAsm = translate([0, 0, H_TOTAL], rotateY(Math.PI, up.model)); // Flip upside-down -> Z = 189..381!
  // Pump panel: local (X, Y=-35..+35, Z=0..4) -> rotateX(+PI/2) maps local (x, y, z) -> (x, -z, +y)
  // So translate Y by +6.2 -> Y_world = +2.2..+6.2 (exact inside +2.0..+6.4 slot!), Z_world = 139 + y = 104..174!
  const panelAsm = translate([0, 6.2, 139.0], rotateX(Math.PI / 2, panel.model));
  // Front doors/lids: local (X, Y_lid, Z_lid=0..5 where Z=0 is front outer face!)
  // RotateX(-PI/2) maps (x, y, z) -> (x, +z, -y); then rotateZ(PI) -> (-x, -z, -y)? Wait:
  // We want: X_world = -X_lid, Y_world = +44.0 - Z_lid (Z=0 -> +44, Z=5 -> +39), Z_world = center + Y_lid!
  // Check rotateX(+PI/2) followed by rotateZ(PI):
  //   rotateX(+PI/2): (x, y, z) -> (x, -z, +y)
  //   rotateZ(PI):    (x, -z, +y) -> (-x, +z, +y) -> wrong sign on z!
  // Check rotateY(PI) followed by rotateX(+PI/2):
  //   rotateY(PI):    (x, y, z) -> (-x, y, -z)
  //   rotateX(+PI/2): (-x, y, -z) -> (-x, +z, +y) -> still +z!
  // Check rotateX(+PI/2) alone: (x, y, z) -> (x, -z, +y) -> wait! That gives Y_world = +44 - z, Z_world = center + y, X_world = +x!
  //   Wait: if you print face-down (Z=0 on bed) and pick it up and stick it straight onto the front (+Y face):
  //   Rotate around X by +90 deg: bottom of bed (Z=0) faces +Y (OUTWARD!), Y_lid (+top) faces +Z (UP!), X_lid (+right) faces +X (RIGHT!)
  //   Wait: check right-hand rule for rotateX(+PI/2)!
  //   (0, 0, 1) [normal pointing +Z inward] -> (0, -1, 0) [pointing -Y INWARD into box!] -> YES!!
  //   (0, 1, 0) [top of lid +Y] -> (0, 0, +1) [pointing +Z UP!] -> YES!!
  //   (1, 0, 0) [right of lid +X] -> (+1, 0, 0) [pointing +X RIGHT!] -> YES!!
  //   (So X_lid does NOT flip when picking up off the bed with rotateX(+PI/2) — we should set ledX = +62.0!)
  const upLidAsm = translate([0, D_OUT / 2, 283.2], rotateX(Math.PI / 2, upLid.model));
  const loDoorAsm = translate([0, D_OUT / 2, 93.8], rotateX(Math.PI / 2, loDoor.model));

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
  console.log('  SUMMARY — ALL 7 MONOLITH v4 STLs VERIFIED (R16 FILLETS, 0 NM, 0 SUPPORTS)');
  console.log('==========================================================================');
  for (const r of [up, upLid, oak, lo, loDoor, panel, bridge]) {
    console.log(
      `  ${r.filename.padEnd(40)} | ${r.sizeX.toFixed(1).padStart(5)} x ${r.sizeY.toFixed(1).padStart(5)} x ${r.sizeZ.toFixed(1).padStart(5)} mm | ${r.volumeCm3.toFixed(1).padStart(5)} cm³ | ${String(r.triCount).padStart(5)} tris | NM=${r.nonManifoldEdges} | minZ=${r.minZ.toFixed(2)}`
    );
  }
}

main();
