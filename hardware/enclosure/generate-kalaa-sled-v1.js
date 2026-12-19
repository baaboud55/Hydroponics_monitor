'use strict';

const fs = require('fs');
const path = require('path');
const { primitives, booleans, transforms, extrusions } = require('@jscad/modeling');
const stlSerializer = require('@jscad/stl-serializer');

const { cylinder, cylinderElliptic, roundedRectangle } = primitives;
const { union, subtract } = booleans;
const { translate } = transforms;
const { extrudeLinear } = extrusions;

/**
 * KALAA-SLED-V1 Mechanical Specification (units: mm)
 * Target enclosure: 200 x 120 x 75 mm IP65 ABS electrical box
 * Material: PETG or ASA (minimum 3-4 perimeters, 30-40% gyroid infill)
 */
const SPEC = {
  base: {
    width: 164.0,
    height: 94.0,
    thickness: 3.2,
    cornerRadius: 4.0,
  },
  pcbStandoff: {
    pitchX: 92.0,       // Hydromisc PCB mounting pitch (+/- 46.0 mm)
    pitchY: 56.0,       // Hydromisc PCB mounting pitch (+/- 28.0 mm)
    heightAboveBase: 7.5,
    outerDiameter: 7.0,
    insertPocketDiameter: 4.2, // M3 x 5 mm brass heat-set insert
    insertPocketDepth: 6.5,    // Leaves 4.2 mm solid floor beneath pocket
  },
  boxMount: {
    pitchX: 148.0,      // IP65 box floor boss pitch (+/- 74.0 mm)
    pitchY: 78.0,       // IP65 box floor boss pitch (+/- 39.0 mm)
    holeDiameter: 4.5,  // M4 clearance
    countersinkTopDiameter: 8.8, // 90 deg M4 countersink clearance
  },
  airflowSlots: {
    xOffsets: [-22.0, 0.0, 22.0],
    width: 10.0,
    length: 38.0,
    cornerRadius: 4.95, // < width/2 per @jscad/modeling roundedRectangle constraint
  },
  zipTieAnchors: {
    // 4 pairs aligned along bottom entry edge (-Y) for drip-loop strain relief
    anchorCentersX: [-54.0, -18.0, 18.0, 54.0],
    pairHalfSpacingX: 4.5, // 9.0 mm center-to-center (5.8 mm solid bridge)
    centerY: -39.0,
    slotWidth: 3.2,
    slotLength: 8.5,
    cornerRadius: 1.5,
  },
  segments: 48,
};

/**
 * Create a symmetric through-cut rounded slot along the Z axis.
 */
function makeThroughSlot(cx, cy, width, length, roundRadius, plateThickness) {
  const slot2D = roundedRectangle({
    size: [width, length],
    center: [cx, cy],
    roundRadius,
    segments: 32,
  });
  // Extend past Z = 0 and Z = plateThickness to avoid coplanar CSG artifacts
  return translate([0, 0, -1.0], extrudeLinear({ height: plateThickness + 2.0 }, slot2D));
}

/**
 * Build the 4 integrated PCB standoffs (unioned solids and blind insert pockets).
 */
function buildPcbStandoffs() {
  const { pitchX, pitchY, heightAboveBase, outerDiameter, insertPocketDiameter, insertPocketDepth } =
    SPEC.pcbStandoff;
  const baseZ = SPEC.base.thickness;
  const topZ = baseZ + heightAboveBase;
  const overlapIntoBase = 1.6;
  const solidHeight = heightAboveBase + overlapIntoBase;
  const solidCenterZ = baseZ - overlapIntoBase + solidHeight / 2;

  const pocketBottomZ = topZ - insertPocketDepth;
  const pocketHeight = insertPocketDepth + 1.0; // Extend past topZ for clean boolean cut
  const pocketCenterZ = pocketBottomZ + pocketHeight / 2;

  const positions = [
    [-pitchX / 2, -pitchY / 2],
    [pitchX / 2, -pitchY / 2],
    [pitchX / 2, pitchY / 2],
    [-pitchX / 2, pitchY / 2],
  ];

  const bosses = [];
  const pockets = [];

  for (const [x, y] of positions) {
    bosses.push(
      cylinder({
        radius: outerDiameter / 2,
        height: solidHeight,
        center: [x, y, solidCenterZ],
        segments: SPEC.segments,
      })
    );
    pockets.push(
      cylinder({
        radius: insertPocketDiameter / 2,
        height: pocketHeight,
        center: [x, y, pocketCenterZ],
        segments: SPEC.segments,
      })
    );
  }

  return { bosses, pockets };
}

/**
 * Build the 4 countersunk M4 floor mounting hole cutters.
 */
function buildBoxMountCutters() {
  const { pitchX, pitchY, holeDiameter, countersinkTopDiameter } = SPEC.boxMount;
  const plateThickness = SPEC.base.thickness;
  const throughRadius = holeDiameter / 2;
  const cskTopRadius = countersinkTopDiameter / 2;

  // 90-degree countersink cone: expands 1:1 radially vs vertically, ending 0.5 mm above plate top
  const coneStartZ = 1.0;
  const coneEndZ = plateThickness + 0.5;
  const coneHeight = coneEndZ - coneStartZ;
  const coneEndRadius = throughRadius + coneHeight; // Ensures exact cskTopRadius at Z = plateThickness

  const positions = [
    [-pitchX / 2, -pitchY / 2],
    [pitchX / 2, -pitchY / 2],
    [pitchX / 2, pitchY / 2],
    [-pitchX / 2, pitchY / 2],
  ];

  const cutters = [];
  for (const [x, y] of positions) {
    const throughBore = cylinder({
      radius: throughRadius,
      height: plateThickness + 2.0,
      center: [x, y, plateThickness / 2],
      segments: SPEC.segments,
    });
    const countersink = cylinderElliptic({
      center: [x, y, coneStartZ + coneHeight / 2],
      height: coneHeight,
      startRadius: [throughRadius, throughRadius],
      endRadius: [Math.max(cskTopRadius, coneEndRadius), Math.max(cskTopRadius, coneEndRadius)],
      segments: SPEC.segments,
    });
    cutters.push(union(throughBore, countersink));
  }

  return cutters;
}

/**
 * Generate the complete watertight KALAA-SLED-V1 geometry.
 */
function generateKalaaSledV1() {
  const { width, height, thickness, cornerRadius } = SPEC.base;

  // 1. Base plate (164 x 94 x 3.2 mm, R4 mm corners)
  const base2D = roundedRectangle({
    size: [width, height],
    center: [0, 0],
    roundRadius: cornerRadius,
    segments: SPEC.segments,
  });
  let sled = extrudeLinear({ height: thickness }, base2D);

  // 2. Union the 4 PCB standoffs onto the base plate
  const { bosses, pockets } = buildPcbStandoffs();
  sled = union(sled, ...bosses);

  // 3. Collect all cutouts (insert pockets, countersunk box mounts, airflow slots, zip-tie slots)
  const cutouts = [...pockets, ...buildBoxMountCutters()];

  for (const slotX of SPEC.airflowSlots.xOffsets) {
    cutouts.push(
      makeThroughSlot(
        slotX,
        0,
        SPEC.airflowSlots.width,
        SPEC.airflowSlots.length,
        SPEC.airflowSlots.cornerRadius,
        thickness
      )
    );
  }

  const { anchorCentersX, pairHalfSpacingX, centerY, slotWidth, slotLength, cornerRadius: zipR } =
    SPEC.zipTieAnchors;
  for (const anchorX of anchorCentersX) {
    for (const side of [-1, 1]) {
      cutouts.push(
        makeThroughSlot(
          anchorX + side * pairHalfSpacingX,
          centerY,
          slotWidth,
          slotLength,
          zipR,
          thickness
        )
      );
    }
  }

  sled = subtract(sled, ...cutouts);
  return sled;
}

function saveSTL(model, outputPath) {
  const rawData = stlSerializer.serialize({ binary: true }, model);
  const buffer = Buffer.concat(rawData.map((chunk) => Buffer.from(chunk)));
  fs.writeFileSync(outputPath, buffer);
  console.log(`Generated ${outputPath} (${buffer.length} bytes)`);
}

function main() {
  const sled = generateKalaaSledV1();
  const outputPath = path.join(__dirname, 'kalaa_sled_v1.stl');
  saveSTL(sled, outputPath);
}

main();
