# PERF-004 — Mobile render-budget preview

## Real-device report and goal

On 23 December 2026, the owner confirmed that the mobile input/pacing
preview improved movement a little and that a canvas swipe now changes
direction, but takes approximately **four seconds** to respond. That is
not production-ready. The target for the next device gate is sustained
playable rendering (at least 30 FPS as a first floor) and touch-to-render
latency below 100 ms, without multi-second stalls. Software rendering
measurements and submission latency cannot establish touch-to-photon delay.

## Isolated candidate

Base: `dodot/aob-mobile-pov-fast` at `4f7890935952993f0c320300b03a71d92333113e`.
Opt in with `mobileBudget=on`; omit that flag for the original exact-source
path. No main merge, production promotion, physics or vehicle-population
changes.

### Source-derived mobile geometry

`scripts/nh-mobile-fleet-budget.mjs` offline generates variants from the eight
authoritative GLBs using Meshoptimizer, preserving the node hierarchy, authored
wheel transformations, material names, primitives, paint IDs and world fit.
The original GLBs and gallery stay byte-exact. The build checks bounds within
2.5% per axis and reopens all compressed output before writing its manifest.
At runtime the manifest must match each authoritative source SHA. Variants
are separate, generated build outputs, not replacements for source assets.
Small primitives and transparent glass geometry are preserved; larger opaque
primitives are simplified independently. They are an intentional mobile
quality trade-off, not pixel-identical exact geometry.

| Model | Source instanced triangles | Variant instanced triangles |
|---|---:|---:|
| Cybertruck | 100,576 | 85,326 |
| Temerario | 562,835 | 164,148 |
| Revuelto | 547,716 | 139,657 |
| Defender | 50,142 | 25,068 |
| BMW M4 | 206,593 | 192,527 |
| Range Rover | 521,948 | 107,140 |
| Hilux | 49,912 | 24,956 |
| Dodge HP | 646,834 | 129,366 |
| **Total** | **2,686,556** | **868,188** |

67.7% fewer fleet triangles; compressed assets 17,094,976 → 10,706,708 bytes
(37.4% fewer bytes). Source GLB node names, transforms and material names
are round-trip validated. Simplification can change fine details; visual
acceptance on the owner's phone remains required.

### Refraction cost

Two original Lamborghini GLBs have six KHR_materials_transmission glass/lens
materials. Babylon 9.29 loads a TransmissionHelper, with a 1024px half-float
render target, four samples and mipmaps by default, additionally rendering
opaque scene objects for refraction. Mobile variants preserve the glass
geometry and base tint/texture but use alpha-blended glass instead, so these
cars do not install the helper. This drops the extra expensive scene pass;
the original source/gallery path retains refraction. The mobile profile also
turns off main-framebuffer MSAA.

### GPU queue and resolution

A WebGL2 fence limits the game to one outstanding GPU command stream.
The engine polls with a zero timeout; it never blocks with `gl.finish`
or synchronous readback in gameplay. If the GPU has not completed the
previous submitted frame, skip that refresh and let browser input run.
If sync is unsupported/fails, fall back without the gate. Dynamic pixel
budget increases hardware scaling after sustained frame intervals above
45 ms and slowly recovers after stable sub-26 ms intervals. Scaling is bounded
and starts at or below CSS resolution in the experimental profile. Existing
saved quality settings are not altered. Independent local controls:
`gpuQueue=off`, `adaptiveScale=off`.

### Diagnostics

Pause → Performance diagnostics → Export JSON; during normal play there
is no obstruction. Export identifies the profile, batching, GPU-gate
skips, resolution, FPS cap and active geometry; separately records actual
rendered FPS, foreground stalls >1 s and lifetime maximum interval.
Hidden and paused time is excluded; multi-second foreground intervals
are no longer silently dropped. Touch p95 ends at render submission
(not display). The original browser-refresh export is not a comparable
actual-render measurement.

## Owner playtest

Use the mobile-budget preview on the same Android phone and same graphics
preferences. Try a short walk and repeated horizontal swipes. Then pause and
export once. A good median alone is not acceptance: visible freezes and
delayed camera motion must disappear. Compare to the previous exact-source
profile only if the user needs a controlled A/B and both runs are measured
with the same new diagnostic collector. Never merge without explicit
owner greenlight.

## Matched local render fixture (not Android evidence)

Chromium ANGLE SwiftShader, 854×300, identical camera, eight car placements,
lighting, wheel pose, exact rigid batching enabled in both, no MSAA in either.
Eight warm-up frames then 16 synchronized software render samples. Source
fixture was run twice, once before and once after the candidate. All eight
real model instances loaded in the candidate; verified TransmissionHelper
present in source, absent in mobile variant. Candidate canvas capture shows
all eight recognisable vehicles in the same placement; close-up approval is
still required.

| Measure | Source (two runs) | Mobile variant |
|---|---:|---:|
| Actual active indices (including extra pass) | 16,075,815 | 2,604,570 |
| Draw calls | 729 | 427 |
| Median synchronized software render | 22.5 / 18.3 ms | 12.8 ms |
| p95 synchronized software render | 42.3 / 21.5 ms | 26.0 ms |
| Import + instantiate | 6.58 / 5.05 s | 4.55 s |

Active index submissions decreased 83.8%; draw calls decreased 41.4%.
The renderer timing variation is substantial; the small-sample p95 was
not consistently better across runs. These isolate fleet geometry and
refraction, not the full world or touch-to-display behavior.

## Whole-world startup follow-up

The first mobile-budget candidate still experienced long stalls in a full
North Heights software-renderer browser smoke, unlike the isolated fleet
fixture. The initial world was drawing behind the blocking loading screen
while the original lamps were imported after gameplay became available.
A follow-up keeps incomplete world frames out of the GPU queue, finishes
the two original streetlamp imports in boot (not after play begins),
starts on a conservative 1.35× adaptive hardware scale, and suppresses
optional building warm-ring preparation while an actual camera drag is
pending. The GPU fence also covers the first initialized render.

A 15-second mobile-emulated SwiftShader smoke using the same canvas swipe:
first mobile-budget revision observed one 12,544 ms touch-to-submit sample
and three completed intervals; with the startup follow-up the sample was
6,396 ms and eight completed intervals. This is a single controlled-ish
software-renderer smoke per variant, with substantial background loading
and timing variability; not a production FPS or latency claim. The later
smoke verified the real route, all eight cars and contact hulls, no
transmission pass, joystick/canvas hit targets, and Pause JSON export
retaining multi-second stalls. It demonstrates the full world still needs
real-device validation, not that production readiness has been achieved.
The isolated fleet count and source hash evidence remain unchanged.
