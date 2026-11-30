# Reese P-19 first-person viewmodel

**Status** — Proposed for implementation review.  
**Baseline** — `main` at `07cd2f0`, the released M4A1 and MPX-9 integration.

Reuse the released Reese hand and sleeve geometry, materials and finger detail. Author a pistol-specific pose against the existing P-19 mesh. Its source model already defines distinct `gripR` and `gripL` landmarks near the handle. Use those as initial references and verify contact against the actual mesh.

| File | Planned work |
| --- | --- |
| `scripts/author_reese_m4a1.py` | Add a P-19 authoring variant using the existing Reese mesh and rig. Preserve the existing rifle and MPX-9 exports. |
| `public/GLBs/Characters/ReeseFirstPersonP19.glb` | Export the fitted pose with `WeaponSocket` and `P19_Ready`. |
| `src/game/character/reese-first-person-viewmodel.ts` | Register the pistol asset and ready placement. Use the existing P-19 ADS placement as the starting point and verify sight framing. |
| `src/routes/guns.tsx`, `src/ui/menus/reese-ready-review.tsx` | Add the isolated P-19 review at `/guns?review=reese-p19`. |
| `src/game/character/reese-player-001.ts` | Add P-19 to the authored weapon mount lifecycle after isolated acceptance. |
| `src/test/lms-fpv-001.test.ts` | Cover P-19 selection, single-instance reparenting and transitions among the three authored viewmodels. |

## Sequence and acceptance

1. Fit the reused hands against the game pistol in the authoring scene. Check the silhouette and cuff continuity in the isolated first-person frame. Inspect both sides for clipping and visible contact. Review desktop and mobile landscape framing before North Heights integration.
2. Attach the existing P-19 instance to its socket in North Heights. Move hands and pistol together during ready and ADS. Preserve existing P-19 firing behavior and restore the world mount on camera exit, unequip and driving.
3. Verify rapid M4A1, MPX-9 and P-19 changes while assets are loading, including actor disposal. Verify the camera stays clear of the local body and that the two released poses still look the same.
4. Run focused validation, TypeScript, the full test suite and build. Obtain separate authorization for Vercel preview and for any merge or production deployment.
