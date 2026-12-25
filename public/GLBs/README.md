# GTD GLB asset registry

All source and generated GLBs belong under `public/GLBs/`.

| Directory | Purpose |
| --- | --- |
| `Cars/` | Six owner-supplied original vehicle models (binary unchanged) |
| `Cars/Generated/` | Wheel-rigged derivatives generated at build time |
| `Nature/` | `leaves.glb`, original 3D foliage |
| `Characters/` | Verified `ual.glb`, staged at build time |
| `Characters/Soldiers/` | `soldier.glb` (102 clips), `soldier-vesper.glb`, `soldier-m4a1.glb`, `soldier-mpx9.glb` (13 clips each) and `soldier-p19.glb` (6 clips) |
| `Experimental/` | `ergoninane-fast-71.glb`, retained inactive |
| `Infrastructure/` | Reserved for infrastructure models |

`public/` becomes the web origin root. Runtime asset URLs therefore begin with `/GLBs/`. New GLBs must be placed into an asset-type category, never in the `public/` root or in per-file directories. The eight source files were moved via their original Git blob SHA without re-encoding or changing their bytes. The build scripts also place generated models under this directory.

The five soldier exports share a 65-joint UAL rig. Each armed file includes the soldier and its animated `WeaponMount`. Load one variant per actor. The unarmed model retains the original flight and hover clips. Source: [3D-gen armory](https://github.com/kuzivakwashetembo8/3d-gen/tree/766f1ca8fe929c98242724b4cdab38ed2eb45669/exports/ual-soldier).
