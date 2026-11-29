# FPV-HANDS-001 — Visual acceptance log

## Test 01 — 2026-11-29

**Result: FAILED.** Tested commit `30401a505c833afae25fd1627517ecfdcf76365d`; Vercel preview `dpl_4fr1HwkfXxW9msqLPZbbRt99MtnQ`.

Evidence: owner-supplied screenshots `Screenshot (856).png` (AOB) and `Screenshot_20261127_223348_Call of Duty.jpg` (COD Mobile). These are conversation attachments, not repository files.

### Articulation of the visual discrepancy

| Criterion | AOB observed | COD reference observed |
|---|---|---|
| Character geometry | No visible hands, forearms or sleeves around the rifle | Visible supporting arm and sleeve extend toward the weapon |
| Grip | No visible anatomical contact with the weapon | Supporting limb visibly connects to the forward weapon area |
| Screen composition | Rifle occupies an isolated region in the lower-right, with visible space beneath and around its stock | Weapon and arm silhouette extend beyond the bottom edge, creating continuity with the implied player body |
| Weapon presentation | Appears suspended independently of the character | Appears held by the character |

The COD screenshot does not clearly expose both hands; it establishes the desired visible anatomical continuity, not proof of every grip detail. The AOB screenshot does not establish whether geometry is absent, hidden, clipped, incorrectly skinned or positioned outside the camera. The discrepancy is not merely weapon scale or translation. Moving the rifle alone cannot satisfy the requirement.

### Required acceptance criteria

- Reese's actual skinned arms and hands visibly connect to the equipped weapon, with anatomically plausible right-hand grip and left-hand support where appropriate.
- Forearm/sleeve silhouettes enter naturally from the lower viewport boundary; no floating weapon, detached limbs, exposed cut seams or obvious grip gaps.
- Preserve weapon visibility, aiming alignment, weapon switching and third-person behavior; verify ready and ADS states separately.
- Capture actual browser-rendered evidence before requesting another owner visual check.

### Validation gap and investigation scope

The tested deployment compiled, passed its four dedicated FPV tests, completed packaging and returned HTTP 200. Server runtime scans reported no errors. These checks did not establish browser-side GPU rendering or visible hand contact. The implementation therefore failed its primary visual acceptance criterion despite passing automated checks.

Root cause remains unverified. Investigate arm mesh creation and retained triangles, skeleton binding and transforms, enabled/visibility state, camera layers/frustum and clipping, IK target and residual measurements, and actual draw submission. Distinguish observations from hypotheses; do not declare a fix based on compilation alone.

### Disposition

Visual failure count for this feature: 1. Documentation only at this checkpoint. No corrective runtime changes, manual preview request, merge, production deployment or DDD decommission authorized by this log. Retain the branch for investigation. Await owner direction before corrective work.


## Corrective engineering candidate — 2026-11-29 (not a visual test)

**Owner authorization:** Correction approved after the first failed visual acceptance. The recorded failure count remains **1** until a newly rendered candidate is actually inspected.

### Verified problems and changes

1. The extraction logic assumed an editable `Mesh` and previously supplied no mesh-level retained-triangle audit. It now explicitly requests real cloned geometry (`doNotInstantiate:true`), logs per-mesh triangle retention and requires both skinned arm chains. Merely creating an `AssetContainer` clone was not proof of arm rendering.
2. A retained mesh can inherit hidden/inactive flags. The extracted skinned meshes are explicitly enabled, visible and selected for rendering; non-arm geometry is still disabled, and cloned geometry is isolated from the world actor.
3. The old camera-space rig origin `(0,-1.58,-.18)` puts the source-model arm/shoulder joints behind the forward-positioned weapon grip targets. The supplied `Reese.glb` has a mesh height of approximately 2.19 source units, scaled to 1.78 game metres. Arm bone translations place upper-arm joints at approximately ±0.233 source X, Y=1.788; forearm and hand offsets yield about 0.636 source units total reach (roughly 0.52 game metres). The previous relative placement makes some ready/ADS wrist targets unreachable. The candidate uses 180° yaw and origin `(0.175,-1.75,0.50)` to bring the shoulder anchors within the target envelope without moving the weapon, while preserving offscreen shoulder entry.
4. The authored GLB animation groups can overwrite arm IK if IK executes before the engine evaluates animation for that frame. Target alignment has been moved to a Babylon pre-render observer so wrist solving happens after the animation update and before drawing.
5. Added a Babylon NullEngine integration test that constructs a genuine indexed skinned mesh and bone chains, asserts triangle filtering and camera-space activation, exercises `gripR`/`gripL` through the render observer, and checks detach/dispose. This is stronger than source-string assertions, but is not equivalent to browser/GPU visual acceptance.
6. On-screen witness logging now includes the extracted triangle count, active mesh count, wrist/grip positions and residuals after animation/render staging. A residual above 0.15m after 30 active frames is logged as an error. Browser-side diagnostics are needed to validate that these witnesses reflect an actual draw.

### Remaining gates

- Confirm TypeScript compilation and the new NullEngine test in CI/preview build.
- Capture actual client-side render and verify arm silhouettes enter from the bottom of the screen, both visible hands contact the weapon, and no torso/arm extraction seams are visible.
- Verify M4A1, MPX-9 and P-19 at ready and ADS, weapon changes and third-person return.
- Never count a passed build or server HTTP response as a visual pass. The branch remains unmerged.


## Visual test 02 — FAILED

Owner evidence: Screenshot (857).png, supplied in conversation. Corrective preview candidate 343ad417. Partial dark limb-like geometry and a small skin-colored region now enter the lower viewport, but no visible hand-to-rifle contact exists. Rifle remains suspended. Geometry visibility has improved, anatomical continuity has not. Exact skeletal cause remains unverified. Failure count: 2. Owner authorizes one final corrective attempt; if visual test 03 fails, document all attempted solutions, prohibit merging and delete the branch under DDD. No merge or production deployment authorized.
