# North Heights Caraspace prop handoff

Transfer the lightweight cosmetic prop from 3d-gen `soldier-animation` into AOB `feature/north-heights-caraspace`.

| File | Planned change |
| --- | --- |
| `public/GLBs/Characters/Caraspace-Weapon.glb` | Copy the verified `SOLDIER_Weapon_Preview.glb` from 3d-gen. Record the source revision and checksum. |
| `src/game/character/north-heights-caraspace.ts` | Load the prop once and attach its root to the imported `WeaponR` socket. Preserve the authored grip transform across Babylon's glTF coordinate conversion. Dispose the prop with the scene and keep the character visible if the prop fails to load. |

Confirm that the existing AOB GLB retains the socket and the expected clip names. Use the existing rifle low-ready idle for the equipped display if it provides a clean grip. Keep the placement visual-only. Check the prop follows the hand as it animates, the character remains grounded, and Reese's spawn is clear. Run type checking and relevant North Heights tests. Preview deployment requires separate authorization.
