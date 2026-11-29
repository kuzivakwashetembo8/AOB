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
