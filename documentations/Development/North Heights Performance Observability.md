# North Heights — Performance observability v1
Status: feature-branch preview only; no optimization or source GLB change.
Supabase project: Age of Abundance (`nwzuklwijuserreyenyw`).
Vercel project: age-of-abundance; branch feature/nh-cybertruck-traffic.
The linked Vercel Connect Supabase OAuth connector is user-scoped MCP (administration), not a service-role game credential.
The browser posts bounded write-only batches to a Supabase Edge Function; the function's built-in server-side service role calls an atomic, role-restricted RPC.
The browser can submit anonymous preview telemetry without player authentication. The existing public legacy anon JWT sent by the client confers no table or ingestion RPC rights; the function does not compare or require it. Supabase gateway JWT verification is disabled for this function only. Origin checks are advisory, not caller authentication; validation and database quota limits remain mandatory.
The game does not await network delivery and continues offline. No new project dependencies or changes to traffic, assets, graphics settings or physics behaviour.

## Ingestion authentication correction (2026-12-15)
The first live test reached the function (OPTIONS 204), but POST returned 401 with no inserted rows. Removed the redundant exact comparison to the runtime legacy anon key and disabled gateway JWT verification for the anonymous preview ingestion endpoint only. The service credential remains server-side; table grants, RLS, RPC privileges, validation, quota and retention are unchanged. No game-client change was required.

After authentication was removed, actual POSTs reached PostgREST but returned 400 because `startup_operations_check` rejected an operation whose end preceded its start. The endpoint now represents such inconsistent end timestamps as NULL while preserving the reported start, duration, state and other measurements. This is an ingestion compatibility correction, not a change to the original ledger or a fabricated completion time. Valid timestamps and all other SQL constraints remain unchanged.

## Capture
Open the North Heights preview and let it load. Startup operations are sent every 15 seconds and on first playable frame or a terminal failure.
Runtime windows are sent every 15 seconds after the first playable frame, up to 180 samples per session.
For comparison, repeat separate runs with:
- `?cacheCohort=cold` or `?cacheCohort=warm` AFTER intentionally setting those conditions; these labels are developer declarations, not independently verified cache states.
- `?performanceTelemetry=0` disables automatic transport and runtime instrumentation for an A/B overhead comparison. Local loading ledger remains available.
- Stationary, moving and driving sessions. Foreground frames only; pause/visibility gaps are excluded. Movement is classified from observed actor/vehicle speed, not complete camera-motion tracking.

## Temporary traffic rendering A/B (2026-12-17)
- Use `?trafficVisuals=on` (normal/default) and `?trafficVisuals=off` (preview-only, temporary diagnostic). Both import and instantiate the same eight original GLBs, keep traffic simulation, collisions, residency checks, wheel/pose updates and city rendering unchanged. The hidden cohort only disables render anchors and fallback render buckets. Do not walk/drive into visually absent vehicles; their colliders still exist.
- Explicit on/off cohorts send one bounded, best-effort runtime sample every 15 seconds (maximum 180) to the preview-only same-origin `/api/performance-ab` server handler. Vercel console logs contain `[AOB_PERF_AB]` structured JSON with session UUID, release SHA, cohort, sample number, time since navigation and since playable, coarse device/quality metadata, and measured runtime metrics. Ordinary sessions without an explicit cohort keep the original Supabase payload and transport; experiment runs do not send to Supabase, and the existing local startup ledger remains intact. No database or Supabase configuration changes. The endpoint checks same-origin, size and strict field allowlists; preview access controls are unchanged. Client samples are untrusted and delivery is not guaranteed; the server does not implement a global submission quota. Retrieve Vercel runtime logs promptly (retention depends on the plan), filtered by exact deployment and `[AOB_PERF_AB]`. Do not use readiness logs as measurements. `traffic_visible` is the renderer's visible count (0 in off); `traffic_render_candidates` is the unchanged eligibility/visibility count before the diagnostic gate. Actual draw calls and active indices are measured independently. `main_thread_long_task_count` and `main_thread_long_task_ms` are observed deltas from the existing ledger's long-task observer since first playable / previous captured sample; null if unsupported. Observer delivery is asynchronous, and gaps from pause/background can include unrelated work; use uninterrupted foreground captures only.
- Compare the same preview SHA on the same device, with matching quality, FPS cap, resolution, camera and declared cache condition. Keep the default spawn stationary, no boarding, movements, camera turns or backgrounding. Allow 30 seconds to settle after first playable, then capture at least 90 seconds per run. Alternate on/off pairs; repeat ideally three times. Compare actual rendered-frame intervals/p95, FPS, active indices, draw calls, long-task and physics measures, candidate count, traffic population and render-buffer size. Do not average per-window percentiles as if they were pooled frame percentiles; compare per-window p95 distributions with sufficient interval samples.
- A fixed traffic seed is preserved; wall-clock progression may differ due to frame-dependent step scheduling, so the visible candidates/simulated poses need not match exactly between separate sessions. A/B isolates rendering submission and associated scene work, not isolated GPU time or model import costs. Shader warm-up can also differ; compare settled runtime windows, not boot times. No new dependencies, asset modifications or physics changes. Remove diagnostic mode after evidence is collected.

## Interpretation
- The original ledger is preserved. Resource entries identify observed transfer completion, not decoder or GPU readiness.
- Per-model `fleet:import:` measures Babylon's container-import promise (fetch, parse, decode and related loader work combined), plus source bytes. It does not isolate Draco CPU decode or GPU completion. `fleet:materials:` measures the existing material preparation; `fleet:instance:` measures each initial vehicle clone/fit. The first playable frame is a district-level drawn-frame boundary, NOT proof each individual vehicle appeared or that GPU work finished.
- Resource transfer size can be unavailable. A positive value is network evidence; zero reported transfer with decoded bytes for same-origin resources is cache-or-service-worker evidence, not definitive cold/warm classification. Third-party URLs, queries, detailed errors and raw browser user agents are not sent.
- Runtime frame intervals are from actual Babylon render-loop draws rather than browser RAF callbacks. FPS and percentiles describe up to 1,800 recent interval samples per window. `render_mean_ms` is CPU wall time in scene.render, including onBeforeRender simulation, not isolated GPU time. `physics_mean_step_ms` times actual Rapier world.step calls; body/collider counts are allocated counts, not sleeping/active classification.
- Draw calls and active meshes/indices are Babylon counters at the snapshot, not averaged or equivalent to GPU triangle throughput (instancing, topology, passes matter). `render_scale` is Babylon hardware scaling level; `observer_cpu_ms` estimates measured collector CPU, not all overhead. WebGL GPU memory, GPU timer, thermal state and unsupported heap are unavailable. Browser hardware metadata is coarse, anonymous and best effort.
- Results are untrusted client observations. No account ID, persistent device ID, raw IP, UA, raw errors or position is persisted by this directive. Origin restrictions, bounded request sizes, 25 new sessions per rolling 24h, per-session 260 batches, 1,800 startup operations, 180 runtime samples and 64 runtime error slots bound the preview ingestion footprint. No browsing identity is implied. Anonymous public origins/keys aren't trusted authentication; the cap is deliberate during development. Runtime and startup uploads are best-effort; offline, a crash, or page close may lose remaining in-memory data; there is no manual download requirement.
- 30-day retention is enforced by daily pg_cron deletion; children cascade. RLS enabled with no anon/authenticated grants or policies. Server-only RPC uses SECURITY INVOKER and explicit service_role execution.

## Query examples (Supabase connector)
```sql
select session_id,build_id,outcome,elapsed_ms,metadata,started_at
from public.performance_sessions order by started_at desc limit 20;

select kind,label,state,round(duration_ms::numeric,2) as ms,cache_evidence
from public.startup_operations where session_id = '<session UUID>'
order by started_ms;

select sample_no,elapsed_ms,metrics
from public.runtime_samples where session_id = '<session UUID>'
order by sample_no;
```

## Baseline protocol
Collect at least three deliberate cold and three warm launches on the same build, then separate foreground gameplay captures. Record actual test conditions; don't use unpaired captures to promise a speedup. Establish a 60-second startup budget under defined conditions before making rendering/asset decisions. The collector does not modify assets or optimize the game. Compare runs with transport disabled to estimate instrumentation overhead. Do not infer GPU saturation solely from CPU time.

Schema migration: `supabase/migrations/20261215122317_aob_performance_observability_v1.sql`.
Edge Function source: `supabase/functions/aob-performance-ingest/index.ts`.
