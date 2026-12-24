# AOB-NH-PERF-002 — exact-source fleet draw reduction (review candidate)

**Base:** accepted-car-preview lineage `feature/nh-cybertruck-traffic`, `b5992a2a31ac8eb1258d85e636d388f2f4c62fe0`. This is an isolated branch, not authorization to merge or deploy. Keep all eight original GLBs byte-for-byte, the model-specific contact dimensions, wheel rigs, population, routes and boarding behavior. Prior P0/P1/P2 experiments remain independently selectable.

## Implemented

- Batch compatible opaque GLB leaf meshes under the same rigid body or wheel motion root, reusing the resulting geometry across block arrivals and paint variants. Preserve every submitted triangle, material, UV, normal, source fit, and wheel pivot. Leave blended/alpha-tested, mirrored/nonuniform, animated/skinned, unsupported submesh and live-instance source leaves intact. Never mutate the source containers or asset files. The source gallery retains its original draw path.
- Reuse view/projection inputs across all traffic agents, cache unchanged four-contact road poses, skip repeated identical wheel updates, and avoid building a Sedan matrix for source-GLB agents. Stationary camera turns invalidate the visibility cache; offscreen cars receive their current pose before reappearing. Simulation, traffic physics and interaction residency stay independent of camera visibility.
- Spatially index static building contacts using a conservative 24 m broad phase. Retain the exact previous circle rejection and oriented-rectangle SAT narrow phase. No collision shapes or simulation tick rates changed.

## Evidence (local, December 22, 2026)

An isolated Chromium WebGL test rendered all eight original fleet cars in the same 960×540 scene, same camera, positions, lighting, model colors and wheel pose; 8 warm-up frames plus 20 sampled frames, ANGLE SwiftShader software rasterizer. The first unsafe batching attempt lost Cybertruck instance triangles and was rejected. The corrected version excludes source meshes with active instances and actual per-car rendered triangle counts matched all eight originals. Tests exercise world-position/UV equality of batched vertices, independent wheel pivots, mirrored/translucent exclusions, source instances, cache lifecycle and camera rotation.

| Measure | Original draw path | Candidate |
| --- | ---: | ---: |
| Rendered vehicle mesh nodes | 1,531 | 397 |
| Rendered triangles (sum across fleet) | 2,686,556 | 2,686,556 |
| Draw calls (same scene counter) | 2,942 | 727 |
| Active meshes (scene counter) | 1,539 | 405 |
| Sampled median frame interval | 39.9 ms | 24.1 ms |
| Sampled p95 frame interval | 131.2 ms | 35.6 ms |
| Initial instantiate (includes building reusable batch geometry) | 831 ms | 1,503 ms |

The draw reduction is ~75%; software-rendering intervals are directional observations, **not** Android or full-city FPS proof. Initial batch construction increases one-time startup work; the same source cache is reused for later instances. Triangle count is intentionally unchanged. Original source GLB hash checks passed. A 120,000-query, 180-rotated-building CPU fixture gave 0 divergent collision answers and median 1,563.9 ms → 111.2 ms across five alternating runs (92.9% lower query time); this is not whole-game speedup.

Existing Vitest suite: 896 passed and one release test required an immutable CI Git SHA; isolated rerun with `GITHUB_SHA=$(git rev-parse HEAD)` passed all three release tests. Final TypeScript check and production Vite build passed. All 25 final focused regressions passed, including source asset hashes, block populations, camera visibility, cache lifetime and collision residency.

The production bundle was booted locally through `/north-heights-preview?perfCase=p2&fleetBatches=on&trafficVisuals=on&performanceTelemetry=0` in Chromium software rendering at 640×360. The existing Vite preview server incorrectly returned 404 for the tracked filename containing a space (`Reese (1).glb`); serving the exact same built files with URL-decoding static hosting resolved that local serving issue. The game reached the North Heights objective HUD, admitted all eight original cars and eight solid vehicle hulls, and accepted a short W-key smoke input with no page errors. This is startup/input smoke evidence, not a device FPS or extended driving/collision acceptance test.

## Review and next measurement

Use the existing `/north-heights-preview?perfCase=p2&trafficVisuals=on&fleetBatches=on` path, compare the same build with `fleetBatches=off`. Keep the same camera route, controls, time/weather, graphics settings, real display pixel size and browser/device. Capture frame p50/p95/p99, draw calls, active meshes/indices, startup time, long tasks and physics times. Test a full block departure/return, driving, boarding, pedestrian crossings and lift arrival, and inspect wheel poses, windows and the approved models on Android. Add no further geometry reduction without that review: remaining likely opportunities include distant source-derived LODs, exact texture reuse and adaptive render scale, but each should be measured separately with visible fidelity and interaction gates. The branch is a candidate, not a merge or production release.
