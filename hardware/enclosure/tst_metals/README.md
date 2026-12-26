# Kalaa (كلأ) — TST Metals Sheet-Metal & Rack Fabrication DXF Package

**Target Supplier:** TST Metals (Al-Sulay Exit 18, Riyadh) · Backup: Nawat Metal  
**Format:** AutoCAD R12 (`AC1009`) 2D `.dxf`, exact `1:1` millimeters (`$INSUNITS = 4`, `$MEASUREMENT = 1`)  
**Finish:** Matte-white `RAL 9010` electrostatic powder coat (humidity & splash resistant)  
**Generator & Verifier:** `node generate_tst_metals_dxf.js`

## Layer Legend (For Riyadh Laser & Press-Brake Shop)

| DXF Layer | Color | Shop Instruction |
| :--- | :--- | :--- |
| `CUT_OUTER` | Red (`ACI 1`) | **Laser cut through** — outer part perimeter |
| `CUT_HOLES` | Red (`ACI 1`) | **Laser cut through** — mounting holes, bores & grommet cutouts |
| `BEND_LINES` | Blue (`ACI 5`, dashed) | **Press-brake 90° bend line — DO NOT CUT** |
| `REFERENCE` | Green (`ACI 3`) | **Assembly / frame reference geometry — DO NOT CUT** |

## Exported Files & Verified Dimensions

| File | Part Description | Material / Thickness | Exact Size (`mm`) | Key Cutouts & Verification |
| :--- | :--- | :--- | :---: | :--- |
| `kalaa_tst_faceplate_190x110.dxf` | Controller Box Front Faceplate | `2.0–3.0 mm` 5052 Al or Cast Acrylic (`RAL 9010`) | `190.0 × 110.0` (`R8`) | 4× `Ø4.2 mm` M4 holes (`174×94 mm` pitch), 1× `Ø5.0 mm` status light-pipe at `(165, 89)` |
| `kalaa_tst_pump_shelf_220x62.dxf` | Detached Wet-Bay 4-Pump Shelf | `2.0 mm` 5052 Al or `1.5 mm` Steel (`RAL 9010`) | `220.0 × 62.0` (`R4`) | 4× `Ø36.2 mm` pump bores (`55 mm` pitch), 16× `Ø3.4 mm` M3 holes (`44 mm` screw crosses), 4× `Ø4.5 mm` M4 corner holes |
| `kalaa_tst_cabinet_door_646x366.dxf` | Lower Cabinet Magnetic Service Door | `1.5 mm` Steel or `2.0 mm` Al (`RAL 9010`) | `646.0 × 366.0` (`R4`) | Centered `120 × 14 mm` top finger-pull notch, 4× left soft-close hinge holes (`Ø4.5 mm`), 2× right magnetic latch holes (`Ø4.2 mm`) |
| `kalaa_tst_dry_wet_bulkhead_320x406_flat.dxf` | Internal Dry/Wet Partition Bulkhead | `1.5 mm` Steel or `2.0 mm` Al (`RAL 9010`) | `320.0 × 406.0` flat (`366` wall + `2× 20` flanges) | 4× `Ø4.5 mm` IP65 box holes (`180×100 mm` pitch, high dry zone), 1× `Ø22.0 mm` EPDM drip-loop grommet hole below box, 4× `Ø5.5 mm` flange holes |
| `kalaa_tst_rack_front_elevation_650x1250.dxf` | Batch 1 Rolling Rack Reference Elevation | `25 × 25 mm` welded/bolted steel or aluminum frame (`RAL 9010`) | `650.0 × 1250.0` (`D = 350.0`) | `60 mm` caster plinth, `370 mm` cabinet, `18 mm` oak top deck, 3× `100×50 mm` NFT shelves (`260 mm` pitch) |

## Verification Gate
All 5 DXF files are checked by `generate_tst_metals_dxf.js` for valid AutoCAD R12 section/EOF syntax, zero degenerate segments, zero duplicate arcs, zero collinear overlapping lines, and `>= 0.5 mm` clearance between all `CUT_HOLES` circles.
