# North Heights mobile input and render pacing (PERF-003)

Candidate based on `dodot/aob-car-preview-fast` at
`344443c22cbf368ecfa82733717ec66f7573613c`; no main merge.

## Android feedback, 23 December 2026

The diagnostic panel intersected the left joystick in landscape. The player's
export (3,007 display-refresh intervals) reported p50 11.1 ms, p95 22.3 ms,
p99 199.7 ms, 95 intervals over 50 ms (3.16%), maximum 911.7 ms, 8 cars.
The old collector used browser RAF, not actual rendered gameplay frames; the
11.1 ms median suggests a roughly 90 Hz display, not 90 rendered FPS. The
sample also included boot and was not a controlled benchmark.

## Changes

- Collect actual completed playable render intervals and touch event to
  render-submission latency (not display latency). No sampling during boot,
  explicit pause or hidden tabs; no periodic diagnostics React update or
  percentile sort while playing. In Pause → Performance diagnostics,
  review metrics and export JSON. Gameplay has no diagnostics overlay.
- Noninteractive HUD metadata no longer captures camera drags. Actual
  buttons remain clickable. Recover pointer capture after OS interruptions,
  and do not request Babylon scene mesh picking on the input path.
- Fractional render deadline replaces time-since-last-draw throttling. At
  90 Hz, an intended 60 FPS no longer rounds down to 45 FPS. Time step uses
  actual elapsed render time (bounded at 50 ms), not the display refresh
  delta from a skipped render. No catch-up burst on stalls or resume.
- Keep streetlamp residency anchored to the actual controlled player/car;
  stationary orbit should not rebuild lamp instance buffers or reselect
  local lights. Detached Machine viewing still follows its viewing location.
- Stop the loading ledger HUD timer once the game becomes playable.

The exact fleet GLBs, count, material geometry, wheel motion, contact hulls
and prior batching remain intact. No intentional quality or draw-distance
reduction; no saved preference changes.

## Verification protocol

On the same phone, route and saved graphics settings, load
`?perfCase=p2&trafficVisuals=on&fleetBatches=on&worldPerf=1`.
Wait until playable, walk with the left joystick and drag the open game
canvas in both directions for 30–60 seconds. Pause, select Performance
diagnostics, export JSON. Compare the frequency of long frames and
touch.render.p95Ms over repeated runs. Prior p50/p95 values from display
RAF are **not directly comparable** to rendered-frame metrics. Real-device
touch response and GPU/display latency remain to be validated.

## Local checks

- 27 focused tests passed, including simulated 60/90/120/144 Hz refresh
  cadence, pause/resume, touch input, lamp residency and manual telemetry.
- Full suite: 901 passed, six failures were on derived vehicle inputs while
  the prebuild scripts were still generating the files. After generation,
  reran those five test files: all 22 tests passed, including all six
  formerly failing checks.
