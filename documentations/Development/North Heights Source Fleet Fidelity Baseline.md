# North Heights source-fidelity fleet baseline

All eight AOB_*.glb assets in `public/GLBs/Cars/` are restored from the supplied originals, byte-for-byte. No decimation, texture recompression, quantisation, welding, mesh splitting or material rewriting was applied to these files. The runtime manifest records all SHA-256 hashes and source mesh/primitive/triangle counts. Orientation, scale and ground contact are provided by a runtime source-fit transform; wheelbase and collision dimensions are source-fit estimates, not factory-certified specifications.

## Temporary wheel rigging limitation (owner confirmed)

| Model | Wheel state | Source paint |
|---|---|---|
| Cybertruck | Four original independently mapped wheel assemblies | Original finish retained |
| Lamborghini Temerario | Four original independently mapped wheel assemblies | Original finish retained |
| Lamborghini Revuelto | Four original independently mapped wheel assemblies | Original default; deterministic isolated untextured paint variants |
| Land Rover Defender | TEMPORARY STATIC — combined source geometry | Original finish retained |
| BMW M4 Competition | TEMPORARY STATIC — combined source geometry | Original default; deterministic isolated untextured paint variants |
| Range Rover Sport 2018 | Four original independently mapped wheel assemblies | Original default; deterministic isolated untextured paint variants |
| Toyota Hilux | TEMPORARY STATIC — combined source geometry | Original finish retained |
| Dodge HP | TEMPORARY STATIC — combined source geometry | Original finish retained |

The BMW has combined wheel meshes; the Defender, Hilux and Dodge have single body/wheel meshes. Those vehicles move, steer and collide using the existing traffic simulation but the visual wheel geometry does not spin or steer. Do not attempt another geometry split until a separate rigging pass is approved. For the four articulated vehicles, wheel motion is applied in the original hierarchy around measured hubs, avoiding source-node reparenting.

## Verification boundaries

- Original GLBs: 17,094,976 bytes total, with 2,642,932 source-mesh triangles (counts do not account for repeated instances).
- The highest-detail originals have many primitives, and may be expensive to render. This stage intentionally does not introduce LOD, material batching, mesh simplification, or a performance management engine.
- Existing traffic identities, block population policy and simulation are unchanged. Runtime paint changes only affect explicitly listed, untextured body materials.
- Automated tests verify source integrity, original hierarchy and manifest values, not actual visual quality or FPS. Owner visual approval is required before a separate runtime performance-management or wheel-rigging stage.
