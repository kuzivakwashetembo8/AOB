# Finch HQ corner encounter

**Status:** Proposed for implementation review. Owner noticed slower gameplay in the approach preview. Record the observation without profiling or changing performance settings.

Place four Caraspaces total, one near each corner of Finch HQ, in the opt-in Caraspace Warfare route. Use actual HQ footprint and ground geometry to position them just outside the building, with clearance at the entrance. Keep the base North Heights route and the accepted standalone Caraspace behavior available.

| Path | Planned change |
| --- | --- |
| `src/game/experiments/north-heights-caraspace-zone.ts` | Define four HQ corner anchors from the authored footprint and validate walkable clearance. |
| `src/game/experiments/north-heights-city-8.ts` | Own encounter creation, feed Reese's live actor pose and scene visibility data, and dispose the encounter on exit. |
| `src/game/character/north-heights-caraspace.ts` | Reuse the existing actor, prop socket and animation binding. Create independent pose state for the four figures while loading each existing asset once. |
| `src/game/character/reese-muzzle-spark-010.ts` | Reuse the existing machine-gun point-light parameters and pulse behavior. Use an encounter-owned light pool and leave Reese's existing presentation intact. |

When a figure can see Reese, face him, play the embedded rifle firing pose, and pulse the existing machine-gun light at the prop muzzle. Stop the pulses on lost visibility or when Reese leaves the zone. The effect consists solely of the firing animation and light. Keep the encounter free of audio, projectiles, hit or damage events, particles and impact effects.

Check that four models appear on the intended corners, HQ walls block activation, lights follow the prop muzzle, and the encounter clears on navigation or reset. Run TypeScript and targeted North Heights checks. A separate Vercel preview authorization follows implementation.
