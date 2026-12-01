# Reese P-19 first-person viewmodel

**Status** — Implementation approved. Isolated visual review in progress.  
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


## P-19 visual acceptance standard

The 1 December review compares the mobile landscape capture `242154.jpg` from preview commit `bc23be0` with the supplied illustrated reference `242140.webp`. Use the illustration for the hand silhouette and the actual game camera for framing.

| Area | Acceptance standard | Observation on `bc23be0` |
| --- | --- | --- |
| Two-handed silhouette | Both hands converge around one handle. Each hand remains identifiable where the meshes overlap. | The overlapping hands read as a single shape. |
| Visible contact | The visible fingers read as part of their palm and the hands read as one continuous hold around the handle. Check both side views for gaps or visible intersections. | The digits read as a broken stack down one side. |
| Wrist and cuff | Each sleeve leads visibly into its own wrist. The support cuff leaves enough of the wrist and palm visible to explain the overlap. | The support cuff crosses the hand silhouette and hides the transition. |
| First-person framing | At desktop and mobile landscape sizes, the slide and sights remain readable and enough of the wrist and handle stays in frame to assess the hold. | The mobile bottom crop hides much of the lower grip and wrists. |

First resolve support cuff and wrist visibility. Then check the hand outline and finger continuity at the same scale from the first-person camera. Review both side angles before accepting the isolated pose for North Heights. Reuse Reese's released hand and sleeve geometry as the art baseline. The owner set the starting DDD tally at 0/3 and has not assigned a failed attempt for this comparison.

### Separation-first adjustment

The pistol and review camera stayed fixed. A local separated export exposed both wrists and cuffs before the support hand was brought back toward the dominant hand. The joined export retains the wider wrist angle and shorter support cuff. The isolated first-person frame now shows two distinct hand silhouettes. The lower crop still conceals part of the finger overlap. The diagnostic export is available with the authoring flag `--p19 --separate-hands`. Only the joined asset is shipped on this branch.

### Owner visual review — failed 1/3 (1 December 2026)

Preview commit `3e87757` failed the documented standard. In the owner's mobile image `1796114618469.jpeg`, the wrists and hands still appear stacked around the handle. The owner did not observe separation. The separated pose was checked locally and omitted from the hosted review, so that review could only show the joined result.

For the next candidate, make the separated pose directly reviewable in the same framing, with a visible gap between the hands and both cuff-to-wrist transitions in view. Keep the pistol and camera fixed between the separated and joined states so the change can be judged directly. DDD tally: **1/3**.

### Owner visual review — failed 2/3

Preview `5d5b7d0` still showed a band of joining fingers across the camera-facing side of the handle (`242389.jpg`). Move the joining digits to the occluded side in the static scene and close the visible gap between the palms. Keep the hands-apart baseline and review camera fixed. DDD tally: **2/3**.
