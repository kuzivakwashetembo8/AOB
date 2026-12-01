# North Heights Caraspace placement

Place one Caraspace near Agent Reese's initial spawn for visual review. Work on `feature/north-heights-caraspace` and deploy a branch preview after implementation and checks.

| Path | Planned work |
| --- | --- |
| `public/GLBs/Characters/Caraspace Shells.glb` | Reuse the existing asset URL. Inspect its mesh size and embedded clips before wiring it into gameplay. |
| `src/game/experiments/north-heights-city-8.ts` | Attach the placement to North Heights scene initialization after Reese's physics spawn resolves. Dispose it with the scene. |
| `src/game/character/for-north-heights-caraspace.ts` | Add a scoped Babylon loader and placement handle if needed to keep scene code compact. |

Use Reese's live initial physics position as the reference. Choose a nearby walkable spot visible from the starting camera, ground the model on its visual feet, and maintain clearance from the player's spawn and the road. Render one instance in an idle pose using its embedded Idle clip if available. Use an async load with lifecycle cleanup and load the asset once per scene. Keep it visual-only, with no weapon attachment, combat behavior, or collision. Record asset size and count, and keep it outside app-shell precaching.

Run type checking and the relevant North Heights tests. In the branch preview load North Heights as Reese, check that one Caraspace appears grounded near the spawn and that Reese can move normally, and inspect browser and Vercel logs. Report the deployment URL and log link for audit.
