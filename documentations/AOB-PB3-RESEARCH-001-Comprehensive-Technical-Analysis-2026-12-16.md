# AOB-PB3-RESEARCH-001 — Payback 3 comprehensive technical analysis and AOB engineering comparison

**Research completed:** 15 December 2026  
**Documentation consolidated:** 16 December 2026 (Africa/Johannesburg)  
**Status:** Owner-approved documentation-only record; research complete within the available static evidence; recommendations are not implementation authority.  
**AOB inspected baseline:** [main @ 698e0b0366f44ba7a2591a8b15e95821f6543282](https://github.com/kuzivakwashetembo8/AOB/commit/698e0b0366f44ba7a2591a8b15e95821f6543282)

## Executive summary and decision

The owner supplied Payback 3.apk as a technical reference for AOB. The purpose is to extract transferable engineering lessons, retain what is useful, and discard speculative or inapplicable techniques without reproducing proprietary assets, code, or game design. Two completed, read-only research reports are consolidated here; all observed quantities, architectural findings, constraints and source references are retained.

**The conclusion is to retain Babylon.js and Rapier.** Payback 3's native Vulkan implementation is not a reason to replace AOB's browser-oriented renderer or physics. AOB already implements many of the strongest transferable ideas: independent collision data, thin-instance batching, vehicle LOD, bounded entity residency, pedestrian pooling, offline verification and staged loading. Improve these systems using measured evidence rather than introduce another generic architecture.

| Key finding | Verified evidence | AOB implication |
| --- | --- | --- |
| Native split not supplied | Base APK required ABI/density splits; no native libraries under lib/ | Do not infer physics, AI, combat logic or runtime frame rates |
| Shader packaging and material features | 358 structurally validated main shader modules; 6 loading modules; deferred outputs and GGX interfaces | Evaluate material and lighting fidelity within Babylon; avoid wholesale renderer migration |
| Asset organization | 47 decoded data files, 1.67 MB packed to 46.25 MB; separate LOD/hull/morph/texture data | Track transfer, decoded memory, GPU memory and load time independently |
| Public asset redundancy | 22 identical-blob groups, 33,964,030 redundant bytes (14.76% of public source payload) | Audit deployed manifest and aliases before consolidation |
| Measurement gap | Active North Heights FPS limiter can skip actual renders while WORLD-OPT-001 samples browser animation callbacks | Distinguish rendered frame metrics from RAF scheduling before optimizing |
| Existing city architecture | Pooled/limited character loads; block-local traffic; shared geometry and colliders; procedural static world | Preserve behavior and benchmark only narrowly scoped changes |
| Historical risk | Rejected NH-OPT-011 and WORLD-OPT-003 experiments; unestablished causes of measured lag | No resurrection of rejected branches; obtain separate approval and visual acceptance |

### Evidence classification

- **Verified:** Directly parsed APK metadata/content, reproducible package or Git-tree sizes, source-level implementation or documented owner decisions.
- **Inferred:** Functionality suggested by shader symbols or asset names, probable resource/runtime architecture, and conditional optimization hypotheses. Shader presence is not proof of enablement or performance.
- **Undetermined:** Native algorithms, actual game runtime execution and device performance, actual AOB release manifest/download size, GPU allocation and measured improvement.
- **Recommendation:** Candidate work only. Part II is the AOB-specific recommendation and supersedes the initial APK-only priority estimates in Part I.

Research boundaries: the APK is a supplied base component, not a complete installation; no software protection was bypassed, no native code executed, and no proprietary asset transferred into AOB. The public codebase contains this written report only, not the supplied APK or source assets. No gameplay code, dependencies, configuration, assets, or Vercel deployments are modified by the documentation commit.

## Reader guide

- Part I: APK identity, methodology, asset budgets, rendering and shader evidence, geometry/compression, vehicles/characters, audio, UI/lifecycle, and the initial reference-derived hypotheses.
- Part II: Current AOB implementation and code references, measured inventory, failure history, concrete improvement candidates and verification gates.
- Appendix A: Complete duplicate public-file evidence with exact paths, Git blob SHA values and sizes.

## Part I — Payback 3 static APK investigation

The supplied archive is the source of the findings below. The initial APK-only recommendations are retained for research provenance; Part II determines which are relevant to the verified AOB implementation.

### 1. Source integrity and build identification

| Field | Observed value |
| --- | --- |
| Filename | Payback 3.apk |
| SHA-256 | 8fd3d4bd46f58b7e60c5f20aff61a294f85344a24f6b75dadc1c3a186014abd6 |
| On-disk size | 178,526,775 bytes (178.53 MB) |
| ZIP archive entries | 861 |
| Total uncompressed ZIP payload | 179,011,242 bytes |
| Package | net.apex_designs.pb3 |
| Version | 3.0.0, version code 16 |
| Minimum Android API | 32 |
| Target/compile API | 36 |
| Required Vulkan version | 0x401000 (Vulkan 1.1.0) |
| Required split types | base__abi, base__density |
| Available native libraries | Zero under lib/ |
| DEX | 3 files |

All listed ZIP entries passed CRC testing. The package is a base component of a split installation. The native game binary is not present. Android bytecode contains game-specific PaybackActivity JNI/native declarations, but the native implementations cannot be examined. Native engine authorship, physics middleware, navigation algorithms and scheduler internals are undetermined. A native game architecture with a Java Android integration layer is strongly supported, but it is not possible to establish whether the engine is fully proprietary or uses particular middleware.

### 2. Asset allocation

These are on-disk content categories based on uncompressed ZIP entry sizes, not resident memory sizes.

| Category | Files | Bytes | Share |
| --- | ---: | ---: | ---: |
| Music (incl. playlist) | 59 | 70,200,218 | 39.2% |
| Texture containers | 107 | 32,251,520 | 18.0% |
| Speech pack | 1 | 28,528,266 | 15.9% |
| Other game data | 63 | 25,238,379 | 14.1% |
| Android DEX | 3 | 17,056,484 | 9.5% |
| Other | 619 | 2,191,155 | 1.2% |
| Sound effects bank | 1 | 2,027,060 | 1.1% |
| Ambient audio | 6 | 760,555 | 0.4% |
| Shader packages | 2 | 757,605 | 0.4% |

Music, speech, sound-effects bank and ambient content constitute 56.7% of uncompressed archive contents. Most game assets are stored with no additional ZIP deflation, consistent with already compressed inner packages. This does not prove memory mapping or streaming.

**Lesson:** Track disk, network, decoded resident memory, GPU memory, and CPU/GPU time independently. Compressing an asset on disk does not ensure that it remains small when decoded.

### 3. Rendering inventory

#### 3.1 Precompiled shaders and boot separation

The main shader archive is 743,508 bytes. Lossless LZMA-alone decoding yields a 5,946,352-byte package. Its indexed record table specifies 358 shader modules. Every module begins with the SPIR-V magic and a version 1.0 header; each instruction's word count and package bounds were walked successfully. This is structural validation, not semantic validation by a Vulkan driver.

| Stage | Main shader modules |
| --- | ---: |
| Vertex | 135 |
| Fragment | 162 |
| Compute | 61 |
| Total | 358 |

A separate 14,097-byte loading archive uses an LZ4 block and decodes to 24,624 bytes. It contains six modules: three vertex and three fragment. Total across both packs: 364 modules.

**Lesson:** Separate minimal startup/loading resources from scene resources. Precompile or deliberately warm the limited set of shader/material variants necessary for initial play rather than compiling everything on demand or warming every permutation. For a web renderer, use its supported material/pipeline mechanisms rather than transplanting SPIR-V or assuming offline device-specific pipeline compilation is possible.

#### 3.2 Deferred G-buffer and material response

The main modules expose named G-buffer inputs and multiple output locations. Thirty-eight shader modules share this exact six-output signature:

| Location | Semantic |
| --- | --- |
| 0 | Light |
| 1 | Albedo and metalness |
| 2 | Normal and roughness |
| 3 | Motion and Fresnel |
| 4 | Depth |
| 5 | Thickness and anisotropy |

Evidence identifiers include GBuffer_AlbedoMetal, GBuffer_NormalRoughness, GBuffer_MotionFresnel, GBuffer_Depth, GBuffer_Light and GBuffer_ThicknessAniso. These indicate feature-rich deferred shading; attachment formats, resolution scales, resource lifetimes, pass order, synchronization and exact render target count per deployed device are unknown.

GGX and Fresnel-related shader interfaces support physically based reflectance. The material maps contain diffuse, specular/normal and mask/metal groups. Do not equate these file names to an exact PBR channel swizzle without decoding their format and checking bindings.

**Lesson:** Consistent material calibration, normal detail, environment reflection and lighting can produce stronger realism per triangle than indiscriminately increasing polygon count. For a browser game with modest light counts, a well-tuned forward renderer may remain the better choice. There is insufficient evidence to recommend changing our renderer now.

#### 3.3 Rendering features

| Feature | Evidence (shader metadata, not source implementation) | What remains unknown |
| --- | --- | --- |
| Temporal anti-aliasing | dynResTAA, historyCoords, jitter, rejection, depth/motion dilation | Whether every tier enables TAA; exact quality and history filters |
| Dynamic resolution support | dynResTAA and prior-frame resolution parameters | Scale range, adaptive controller, target resolution/FPS |
| Shadows | shadow cascade, blocker, penumbra and exponential shadow map interfaces | Number of cascades, shadow map resolution, update cadence |
| Screen-space ray traversal/reflection | traceScreenSpaceRay_Env, prior-screen colour/depth/motion and reflection identifiers | Which passes use ray traversal; fallback and quality |
| Atmospheric effects | fog volume, scattering, sky, cloud density and cloud-shadow interfaces | Runtime parameters, quality tiers, cost |
| Indirect lighting | output names for indirect spherical-harmonic RGB textures and update flags | Whether this is baked, dynamic, or a mixture in-game |
| HDR and tone mapping | exposure, tonemap, vignette and HDR interfaces; native HDR setting | Actual display support and exposure control |
| Skinning | bone transforms and previous bone transforms | Bone count, rig design, CPU vs GPU animation evaluation |
| Weather and surface treatment | wetness, wind, snow roughness/depth, damage material, emitters | Weather transitions, collision response, persistence |
| Water effects | spectrum initialization, inverse FFT, interactive height, foam and caustics | Runtime dispatch sizes, physics interaction, quality presets |

Shader presence is high-confidence evidence that the build includes the respective shader functionality; it is not evidence of runtime frequency, quality, or measured performance.

#### 3.4 Priorities for our rendering work

1. Establish measured baseline on representative hardware: CPU frame, GPU frame, frame-time percentiles, draw calls, renderable counts, texture memory estimate and shader compilation/loading events.
2. Calibrate material and lighting content using a small original environment test scene. Prefer material reuse, correct texture color spaces, physically coherent roughness/metalness, environment reflections, controlled lighting and shadow softness.
3. If fill rate is the bottleneck, try an appropriate rendering-resolution control and reduce shadow/post-process costs. Use platform-supported AA first. Add TAA only if valid motion/history data and ghosting tests justify it.
4. If draw submission or scene traversal is the bottleneck, prioritize culling, shared materials, instancing and LOD before renderer replacement.
5. Volumetric fog, complex screen-space reflections, FFT water and multi-pass character scattering are potentially expensive. Defer until there is a measured need and a demonstrated hardware budget.

### 4. Data-oriented assets, geometry and memory

#### 4.1 Separate representations

Named asset groups support a design with separate rendering, simplified and collision representations:

| Representative data | Bytes on disk | Interpretation |
| --- | ---: | --- |
| EnvVertData.dat | 5,001,526 | Environment render vertex data; GCV1 container |
| EnvTriData.dat | 184,946 | Environment triangles |
| EnvHullVertData.dat | 130,557 | Environment hull vertices |
| EnvHullTriData.dat | 69,938 | Environment hull triangles |
| EnvHullTriMat.dat | 5,397 | Hull triangle material/index data |
| EnvSimpleVertData.dat | 23,025 | Simplified representation |
| ReducedLodData.dat | 1,656,701 | Reduced LOD data; distinct GCL1 container |
| VehicleVertData.dat | 8,897,176 | Vehicle render geometry; GCV1 container |
| VehicleTriData.dat | 768,088 | Vehicle triangles |
| VehicleMorphData.dat | 1,034,904 | Vehicle morph data; GCM1 container |
| ObjMorphData.dat | 3,288,188 | Separate object morph data; GCR1 container |
| ObjSkinnedVertData.dat | 1,687,930 | Separate skinned geometry; GCS1 container |

Several geometry assets use specialized binary structures. No proprietary assets or format decoder were transferred to our game. File groups indicate a clear separation between dense visual meshes, collisions, animation and object structures. Hull files alone do not establish the collision solver, BVH format, road queries, or exact topology.

**Lesson:** Author independent collision primitives/simplified hulls; use visual meshes only where required. Collision geometry should not automatically mirror all decorative render detail. Preserve the material/surface identifier for footstep, skidding, collision audio or other gameplay feedback if useful.

#### 4.2 Inner compression and decoded memory

Forty-seven .dat files could be independently losslessly decoded as LZMA-alone. Combined disk bytes: 1,674,194. Combined decoded bytes: 46,246,244 (27.6x expansion). Examples:

| File | Packed | Decoded | Expansion |
| --- | ---: | ---: | ---: |
| EnvGeoData.dat | 175,163 | 34,297,200 | 195.8x |
| ObjGeoData.dat | 37,331 | 1,962,000 | 52.6x |
| EnvHullVertData.dat | 130,557 | 437,592 | 3.35x |
| MipGen_android.dat | 66,606 | 1,060,609 | 15.9x |
| VehicleAnimData.dat | 9,709 | 110,764 | 11.4x |

The 34.3 MB environment metadata expansion illustrates why transfer size alone is insufficient. This file's meaning beyond its name and successful decoding is unresolved; actual peak process memory cannot be inferred without measuring the game.

**Lesson:** Use mature, platform-appropriate data formats and tools, e.g. supported mesh compression/quantization and GPU texture compression. Load asynchronously, account for both encoded and decoded memory during uploads, release temporary data when safe, and avoid unbounded concurrent decode work. Prefer standard supported formats over building a custom packer before evidence warrants one.

#### 4.3 Texture organization

All 107 .amct entries share a TCMA header. Twenty-four TexGroup files are further classified by material and sampling behavior: environment, terrain, wrap/no-wrap, distant wrap, apparel, paint alpha, hair, and alpha. Paired diffuse, specular/normal and mask/metal groups have equal header dimensions. Examples (width/height interpretation from consistent 16-bit fields and plausible values):

| Class | Candidate extent | Group count | Sum bytes |
| --- | --- | ---: | ---: |
| Environment | 3456 x 1920 | 3 | 2,620,499 |
| Terrain | 4032 x 3008 | 3 | 5,527,340 |
| NoWrap | 4096 x 3904 | 3 | 5,493,026 |
| Wrap | 3968 x 3840 | 3 | 6,628,270 |
| Distant wrap | 256 x 1856 | 4 | 174,344 |
| Apparel opaque | 2816 x 3328 | 3 | 3,779,452 |

The 24 grouped texture containers occupy 26,605,310 bytes on disk. If all candidate dimensions were ordinary RGBA8 textures decoded simultaneously, the base level alone would be approximately 884.7 MB — this is a hypothetical estimate, NOT actual VRAM use. It demonstrates the value of GPU-native compression, mip/residency control and material grouping. The exact codec, mip count, channel swizzle and device upload format are unresolved.

MipHints_android.dat and a decoded MIPG-tagged MipGen_android.dat indicate explicit platform mip metadata. Reduced distant textures and LOD data indicate different detail representations. The exact streaming policy is unknown.

**Lesson:** Consolidate materials where practical, preserve repeating UVs on tiling surfaces (atlas packing of tiled UVs needs special handling), separate alpha/opaque groups, manage mipmaps and color-space correctly, use supported KTX2/Basis or equivalent GPU-compressed textures if the deployment platform supports them, and compare texture allocation/memory against baseline. Do not atlas everything into a huge sheet by default; assess culling granularity, filtering and mip bleeding.

### 5. World organization and streaming

Environment data is split into render vertices, triangle data, helper records, emissive geometry, hulls, simplified vertices, world vertices, map-like height data, terrain detail and light volumes. Object files separately describe environment parts and prop pieces. This is consistent with asset/object reuse and static versus dynamic boundaries; it is not proof of sector streaming, exact spatial partitioning or level topology. There is no verified native world streaming implementation.

**Recommended pattern if the game has a large world:** bounded active regions around the player/camera; deterministic resource lifetime; shared meshes/materials; load nearby content in advance; unload distant data only when no longer referenced; hysteresis at LOD and region thresholds. For small maps, avoid implementing world streaming until scene/memory costs justify it.

### 6. Vehicles and damage

Vehicle assets explicitly separate vertices, triangles, animation, emissive vertices and morph data. Shader identifiers for damage amount, damage texture coordinates, damage maps, morph magnitude and burnt surface properties support layered visual damage and deformation. Separate metadata for vehicle rotating parts is present.

Verified: visual representation supports multiple deformation and material components. Inferred: damage may combine mesh morphing and material effects, allowing lower-cost deformation than full physically simulated mesh fracture. Unknown: suspension, traction, tire forces, drivetrain, crash solver, deformation triggers, damage levels, doors, wheel transforms and whether collision hulls change with rendered damage.

**Lesson:** Keep gameplay collision/vehicle physics independent from cosmetic damage. Start with one original vehicle's damage feedback (material state or controlled morph, if compatible with the existing stack); only simulate geometry damage or detachable parts if gameplay actually requires it. Preserve good handling and camera feel before visual embellishment.

### 7. Characters and animation

Separate male/female character animation banks, skinned vertices/triangles, skin base hull data, character presets, apparel texture groups, hair-direction textures and skin-detail/pores textures exist. Shader metadata exposes current and prior bone transforms, skin scattering-related symbols, and damage/material interfaces.

This supports rigged animation, visual skin/apparrel separation, and GPU-capable bone transforms. It does not identify animation-state machines, gait blend trees, aiming/IK, hitboxes, AI or exact rig layout.

**Lesson:** Use shared compatible rigs and animation clips across original characters. Optimize animation update rate and skinned LOD according to screen-space relevance where supported. Validate foot sliding, transitions, pose stability and movement responsiveness independently of rendering quality.

### 8. AI, traffic, missions, progression and input

The simulation implementation is absent. The asset inventory and shader metadata do not establish pathfinding, behavior trees, perception, traffic routing, mission scripting, network synchronization, or any server authority model. Android bytecode exposes native integration entry points for completion, play time, screenshots, cloud-save merge, ads, authentication, device rotation, inset/rounded corners, refresh rate, memory trim and Vsync. The interfaces establish integration touchpoints, not the underlying state machine or logic.

Discard any claim about AI algorithm, traffic implementation, mission generation or vehicle handling until a complete legitimate install or controlled runtime observation becomes available.

General recommendations (not verified Payback 3 techniques): budget AI updates according to relevance, cap expensive path queries, profile actor allocation/spawning, and give the player readable reaction and animation feedback. Apply only where existing gameplay requires them.

### 9. Audio

- 58 music audio files plus a playlist: 70,200,218 bytes total.
- Six ambient files by environment/time context: 760,555 bytes.
- SoundData.dat: 2,027,060 bytes.
- Speech.pack: 28,528,266 bytes. A 12-byte header declares 3,970 entries; 36-byte index records give filename, offset and size. All 3,970 ranges are in bounds and nonoverlapping; payload bytes total 28,385,334. All share the audio-container signature. The exact audio codec and playback implementation were not resolved.

The indexed bank supports direct addressing of discrete audio entries without requiring each as a separate file. It does not prove which assets are streamed, preloaded, or cached.

**Lesson:** Budget audio separately. On our target platform, use standard platform-supported compressed audio; stream long tracks where appropriate, cache short high-frequency effects, use contextual ambient layers, and load banks/segments as warranted. Never reuse reference game music, voice or sound assets.

### 10. UI/UX and platform lifecycle

There is a dedicated FE texture/data pair, alongside Android controls and game-specific Java native wrappers. Original in-game menu layout and interaction behaviors cannot be inferred reliably from these alone. Native entry points for insets, refresh rate, HDR, quality pack and memory trimming are directly verified.

**Lesson:** Handle viewport changes, safe areas, focus/pause/resume, refresh-rate-independent frame delta and resource cleanup. Treat supported high/low visual settings as an intentional performance choice and avoid adding optional settings with no demonstrated user need.

### 11. Initial reference-derived recommendation backlog (superseded by the AOB-specific priorities in Part II)

These initial priorities record the lessons from the APK-only phase. The subsequent AOB audit in Part II identifies existing capabilities, rejects redundant work, and refines the candidate order. Neither backlog authorizes implementation.

| Priority | Candidate | Expected benefit | Complexity | Verification gate |
| --- | --- | --- | --- | --- |
| P0 | Frame/load/resource baseline | High; identifies real bottleneck | Low–medium | Record reproducible route/scene, device/browser, p50/p95/p99 frame time, draw calls, render counts, texture estimates, startup/transition timings. |
| P1 | Material, lighting and texture audit | High visual-to-cost ratio | Low–medium | Same camera/lighting test: improve visual coherence without materially increasing GPU frame time. |
| P1 | Culling, instance reuse, LOD and compact colliders | High when CPU/draw/physics budget is exceeded | Medium | Compare fixed benchmark with identical gameplay; record render/traversal counts and p95 frame time; check visual pop and collider correctness. |
| P1 | Resource lifetime and staged loading | High if loading stalls or memory accumulates | Medium | Repeat transitions; measure time-to-interactive, peak and retained allocations, verify no missing assets. |
| P2 | Cosmetic vehicle/environment damage | High perceived feedback if relevant | Medium | Demonstrate on one original model; verify collider stability and frame-time guardrail. |
| P2 | Quality scaling/temporal smoothing | Medium–high if bottleneck is GPU fill rate | Medium–high | Compare low/high load; avoid oscillation, shimmer, ghosting, excessive blur, unstable UI. |
| P2 | Character rig/animation reuse | Medium if population/variety is important | Medium | Benchmark representative actors; test animation transitions and collision. |
| P3 | Volumetric fog, SSR, FFT water, advanced skin rendering | Variable; high GPU risk | High | Only proceed after core game/frame budget stable and the specific visual benefit is required. |
| Defer | Full deferred-renderer/Vulkan migration and custom codecs | Unproven in our context | Very high | Require current platform limitations, measurable benefit, and user approval. |

Frame budget examples: 60 FPS = 16.67 ms; 30 FPS = 33.33 ms. These are universal targets, not measured Payback 3 performance. Set actual requirements according to our hardware and game design.

### 12. Investigation limits and next evidence

The absence of native binaries materially limits the investigation. A legitimate complete split APK set containing the ABI-specific binary would enable further read-only binary inventory, imported-library inspection and symbol-level identification, subject to availability. Runtime profiling or controlled observation could validate whether features are enabled, their render order, frame times, streaming policy and simulation behaviors. Neither step has been performed.

Do not obtain or bypass licensing/authentication protections. The user supplied the current file, and analysis was local and read-only.

The project was subsequently confirmed as AOB. Part II completes the source-level comparison at the pinned canonical main revision. The initial recommendation list is not evidence that the project lacks any particular capability.

### Reproducibility

Used local Python ZIP parsing and CRC validation; standard SHA-256; Android binary-XML manifest/string-pool parsing; DEX string/class-data and native-access-flag parsing; LZMA decoding of eligible internal packages; LZ4 block decode of loading shaders; SPIR-V header, module index, instruction-stream, execution-model and debug-name inspection; and size/offset consistency checks on asset groups and speech bank. No game execution, decompilation to source, or copying of game assets into a project. All reported game-specific implementation claims are limited to static evidence, with inferences explicitly marked.

## Part II — AOB engineering comparison

### 1. Scope and source authority

- AOB repository: https://github.com/kuzivakwashetembo8/AOB
- Inspected canonical main revision: https://github.com/kuzivakwashetembo8/AOB/commit/698e0b0366f44ba7a2591a8b15e95821f6543282
- Main commit: 698e0b0366f44ba7a2591a8b15e95821f6543282; merged PR #27 restoring block-local pedestrian traffic.
- Recursive Git tree: 1,273 entries, complete (not truncated). Source files fetched at the pinned commit via the GitHub connector.
- Payback 3 findings: source base APK v3.0.0; SHA-256 8fd3d4bd46f58b7e60c5f20aff61a294f85344a24f6b75dadc1c3a186014abd6. No native ABI split, runtime execution or firsthand profiling was available.
- During the research phase, no repository writes, deployments, game modifications, or direct visual/performance testing were performed. The present documentation-only commit records the completed research. Repository sizes below are not a Vercel release-manifest measurement. No performance improvement is claimed.

AOB's README is obsolete regarding the state of the 3D engine. At this commit, /game redirects to /world because South Ward is retired. The district registry exposes North Heights alone, via /north-heights-preview. The route directly imports and controls createNorthHeightsCity8. A GameRuntime/RuntimeBridge boundary also exists for the older shell/runtime, but do not assume that the active North Heights controller passes through it; preserve React as UI rather than moving simulation into React.

The existing product direction is combat-first. See the 26 November owner-directed addendum, which orders player combat foundation before broader ops/NPC work. This study supplements that direction; it is not authorization to change priorities or resurrect rejected work.

### 2. Preserve existing strengths

| Payback 3 principle | Verified AOB state | Decision |
| --- | --- | --- |
| Separate collision geometry from render LOD | Rapier ground layers, procedural building colliders, same sedan hull independent of visual LOD | Preserve; avoid unnecessary physics rewrite |
| Shared geometry, differentiated visual detail | Thin-instance city buckets, instanced trees/lamps, three-tier generated sedan visual representations | Preserve; measure remaining culling cost rather than reimplement basic instancing |
| Asset residency/LOD | Block-local traffic and pedestrians, pooled character slots, bounded concurrent loads, LRU for inactive NPC assets | Preserve accepted behavior; instrument before tuning |
| Native or precompiled resource preparation | Local Draco decoder configuration, real loading ledger, active first-render gate and post-first-render lamps/NPCs | Keep; identify actual startup bottleneck first |
| Quality settings | Render clarity modes and pixel-scale caps; quality multiplier; 30/60/120/unlimited FPS settings | Extend only if measured need; no new preference system |
| Weather/contextual audio | Procedural sky, clouds, precipitation, limited vehicle-audio voices, lazy gesture-unlocked Web Audio | Preserve; improve sensory quality with independent small tests |
| Indexed/offline packaging | SHA-256 immutable offline manifest and URL-keyed browser cache with verification | Keep robust integrity and completion semantics |
| Physically based material response | Procedural active city and native sedan buckets use StandardMaterial; advanced transparency/reflection in glass | Main visual opportunity: one controlled original PBR material pilot |
| Advanced deferred renderer | Babylon Engine; no verified active Payback-style deferred G-buffer | Discard migration proposal absent platform-specific performance evidence |

Important: Native Vulkan and browser Babylon have different GPU API constraints. Do not copy across a six-output deferred pipeline, compiled SPIR-V, custom texture packer, or proprietary assets.

### 3. Highest-confidence new finding: duplicate public assets

The Git tree has 204 files under public/ totaling 230,168,689 bytes. This is a source inventory, not the actual installed/downloaded/VRAM size.

| Asset kind | Files | Bytes |
| --- | ---: | ---: |
| GLB | 88 | 134,098,532 |
| WebP | 86 | 88,448,104 |
| PNG | 13 | 3,129,343 |
| MP3 | 1 | 2,931,637 |
| Other | 16 | 1,561,073 |
| Total | 204 | 230,168,689 |

- 60 public NPC GLBs total 46,724,180 bytes (mean approximately 779 KB), consistent with PED002's optimized manifest.
- Source and reference assets outside public/ are separately counted in Git, not assumed to be shipped.
- No separate .ktx2 files are present under public/. Embedded texture codecs inside GLBs were not examined; absence of separate files does not establish lack of GPU-compressed images.
- 22 groups of identical Git blob SHA values (identical bytes) under public/ contain 33,964,030 redundant bytes. These are exact duplicate payloads, not a perceptual image similarity estimate.

| Duplicate category | Sets | Redundant bytes |
| --- | ---: | ---: |
| Glass (root originals vs catalog paths) | 10 | 11,206,882 |
| Wood (root originals vs catalog paths) | 10 | 21,507,412 |
| Brick (root original vs catalog path) | 1 | 639,570 |
| Render finish (two different catalog labels, same bytes) | 1 | 610,166 |
| Total | 22 | 33,964,030 |

Potential maximum public-tree reduction if one canonical byte copy per group were retained: 14.76%, from 230.17 MB to 196.20 MB. This is a theoretical file-payload reduction, not verified deployed network/cache savings.

Examples:
- public/Glass 1.webp = public/assets/surfaces/glass/gls-01.webp (1,130,340 bytes)
- public/Wood 4.webp = public/assets/surfaces/wood/wood-04-rustic-barn.webp (2,752,364 bytes)
- public/brick-wall-image.webp = public/assets/surfaces/brick/brk-01-warm-red.webp (639,570 bytes)
- public/assets/surfaces/render/rnd-01-smooth-painted-exterior.webp = public/assets/surfaces/render/rnd-10-earth-pigmented-mineral.webp (610,166 bytes); different semantic catalog labels may be intentional. Do NOT remove one label.

Why it matters: scripts/offline003-package-game.mjs walks the deployed static output by URL, excludes specific metadata/API paths, and builds a per-file byte-count/SHA manifest. src/lib/offline-game.ts validates and caches each URL. If identical public files are emitted to the final output, each URL is a separate resource. The existing manifest does not deduplicate by content hash. Actual browser storage implementation may also deduplicate internally; no observed storage savings are asserted.

Recommended next step after relevant owner consent: audit actual deployed manifest, catalog URLs, source references, routes, test assets, attribution, and offline readiness before touching assets. Canonicalize byte-identical references only where safe; preserve all logical selections. Keep owner source assets in their intended archival location, do not delete them without approval. If output contains reference-only public assets, report them separately. Prefer a narrow packaging fix or build check over a new runtime asset registry.

### 4. Performance diagnosis: measure actual game frames

North Heights creates its own Babylon Engine and render loop. It renders only when not paused and the configured FPS limiter permits. The active route's opt-in WORLD-OPT-001 session currently samples requestAnimationFrame directly. Its route metric adapter exports pedestrian/traffic populations, controller existence and loading elapsed time. Collector median/p95/p99, >50ms counters, bounded storage and visibility exclusions are useful and already accepted.

However, RAF intervals are display/browser scheduling intervals, not necessarily actual scene-render intervals, because the game can skip rendering with a frame limit, pause, or while loading. A controller existence flag is not the same as first-playable evidence. The collector excludes intervals over one second; such filtering should be reported because it can hide very long visible stalls if measured on the wrong event source. The city has richer internal HUD stats (FPS, traffic residency/LOD/render time, NPC active/pooled/pending/evicted/assignment time, audio voice count) but the current collector callback does not export those detailed numbers.

Recommended smallest diagnostic-only change (requires new plan approval):
- Feed actual scene-render intervals from the existing game render loop into the accepted collector; optionally preserve separately labeled RAF scheduling intervals.
- Add a real-playable/paused gate to distinguish startup, gameplay, transition and background samples.
- Export build identity, platform and graphics settings plus render-buffer dimensions, active meshes/triangles/draw calls if available, subsystem durations and available physics/entity/resource counters. GPU timer only if supported, with unavailable explicitly represented.
- Reuse existing RealLoadingLedger for startup stages and long tasks rather than a new telemetry UI or external telemetry service.
- Record cold and warm load plus stationary walk, run, drive, dense intersection and repeated block crossings on desktop and a representative mobile device, with same settings and same scene. Report p50/p95/p99, hitch count and >50 ms percentage, visible >1 s stalls separately, peak/retained resource counts, loading elapsed, screenshot/visual regressions, and profile overhead.
- Run once with instrumentation disabled to measure the observer's cost.

Acceptance: comparable results with known revision and settings; no behavior change, no data upload, no modified traffic or NPC policy. This is instrumentation, not a promised speed-up.

Historical guardrail: WORLD-OPT-003 asset registry was explicitly rejected; recorded median degraded from 16.7 to 50.2 ms, p95 reached 283.7 ms, >50ms frames reached 51.4% cumulatively. Cause not established. Do not resurrect it, and do not claim these historical measurements represent current main. Reuse the accepted WORLD-OPT-001 only with owner approval of a new bounded change.

### 5. Rendering and lighting: improve visual return on GPU cost

#### Verified current active path
- north-heights-city-8.ts constructs Babylon Engine, Scene, hemisphere/sun lighting, exponential fog, sky/cloud/precipitation systems. Shadows are disabled initially and the settings toggle is applied, but the active controller explicitly says no North Heights shadow generator exists yet. The older environment-controller has a ShadowGenerator; do not attribute it to the active district.
- InstancedCity in north-heights-reconstruction-001.ts uses StandardMaterial buckets, tinted diffuse/specular properties, glass with alpha blending and a procedural spherical reflection texture/Fresnel, and per-family procedural diffuse terrain/road textures.
- north-heights-sedan-traffic-009.ts uses StandardMaterial for paint, glass, rims, lights and shared thin-instance batches.
- Surface material recipes contain roughness and metalness but the active reconstruction's StandardMaterial does not by itself implement the Payback shader material model.
- Street lamps already use imported templates, limited dynamic lights and visibility gating.

#### Recommendation
One original pilot asset/scene: e.g., representative sedan paint, glass and asphalt on one existing street. Reuse owner assets/material identities and compare current versus candidate material response with controlled day/night lighting. Test consistent color, roughness, reflections and texture channel/color-space assignment within the present renderer. Investigate low-cost contact grounding/shadow treatment as a second separate test only if it fits GPU budget. Avoid a citywide shadow-map enable, deferred renderer, volumetric fog, screen-space reflection or high-cost transparency change as a blanket solution.

Potential quality bug to verify, not a confirmed observed failure: renderHardwareScale caps requested buffer dimensions/area before northHeightsHardwareScale006 applies the Ultra multiplier .85. Because lowering hardware scaling raises render resolution, Ultra may exceed the original cap on extreme canvas/DPR sizes. Verify target dimensions under all presets; re-cap final scaling only if tests demonstrate a problem. User settings must remain authoritative.

### 6. Static environment: spatial batching may improve culling

North Heights builds the entire deterministic 10x10 block district before play. InstancedCity.commit constructs one global thin-instance bucket per material, forces the template alwaysSelectAsActiveMesh, and uploads all matrices. This sharply reduces draw submissions, already a strong design. It also means a global material batch is not automatically fine-grained per-block visibility; changing this trades extra draw submissions for fewer visible instances and smaller update/culling regions.

There is a generic representation-lod.ts with near/medium/far/skyline tiers and 12% hysteresis, and streaming-policy.ts describes 85/125 activation/discard radii. Their presence does NOT prove that the active North Heights building path applies geographic loading or building LOD. The active InstancedCity construction is the relevant code.

If measured environment vertex/fill/scene overhead warrants it, test a single existing block group: static shared material templates or spatial buckets sized to maintain batching efficiency; cull by block/visibility; compare active draw count and triangles versus original global buckets. Preserve same collision geometry, street layout, facade appearance, authored distances, trees and lamps. Do not implement full district streaming until benchmark evidence justifies it; current 10x10 city is bounded. Optimize near silhouette/detail first, protect accepted visibility.

Prior NH-OPT-011 DDD: roads developed grass encroachment, lamps intersected buildings, vehicle wheels detached on boarding, and engine audio buzz was unacceptable despite passing builds/tests. Do not port its code, regenerate layout, reposition assets, or modify vehicle control under a rendering performance scope.

### 7. Vehicles and pedestrians: no redundant architecture

- Block-local design: NH012_BLOCK_CARS=8 and NH012_TRANSITION_CARS=8, total 16; PED_BLOCK_ACTIVE=8 plus transition=8. Actual runtime occupancy varies; these are caps/policies, not measured counts. Both use block hysteresis. Current features default to ambient vehicles/pedestrians on, scripted Finch/Diane off. Historical 62/125 vehicles and 100 pedestrians are not current default populations.
- Vehicle renderer has full/medium/distant batches, projected screen-size logic, camera and activity-centre gates, wheel-source transforms and same simulation pose used to update collision hulls. Keep accepted source geometry, driving, board/exit, road contacts, wheel alignment and collision independent of graphics tier.
- Character appearance cache: mobile/desktop max concurrent loads 1/2; block-local inactive asset caps 4/8; max activation per frame 1/2; release per frame 2/4. Containers and rig slots explicitly dispose on eviction. Available appearances 60 at 46.72 MB total; not all loaded at once. Logical actor admission waits for a valid prepared appearance to avoid substitute visuals and invalid actor collision.
- Traffic/pedestrians fixed-step simulation bounded to three steps per render; player Rapier movement advances at 60 Hz with an accumulator. Measure actual simulation/physics work, rather than demanding a new scheduler.
- Reese uses imported rig/embedded animations; accepted alternative UAL humanoid reuses physical capsule. Both are loaded sequentially before first-playable. A possible startup improvement is to evaluate whether alternative character loading is optional for the initial configuration and can safely defer; do not change accepted switching or failure semantics without a dedicated decision. Measure both stages in RealLoadingLedger.

Payback's morph and damage-material separation is useful only if future AOB feature scope calls for visual damage. It is not justification to rebuild accepted vehicle physics, damage or animations. Preserve the previously accepted behavior. Do not infer Payback AI/pathfinding from assets.

### 8. Audio and combat context

Payback's indexed audio bank and separate music/ambient categories contrast with AOB's small public MP3 inventory and current procedural Web Audio vehicle/feedback system with mobile/desktop voice budgets 3/6. AOB's procedural approach minimizes downloads and starts AudioContext on user gesture. It may not deliver the desired natural timbre; the old DDD buzzing issue is historical and not proof that the current implementation fails.

If prioritizing audio, qualify one original or licensed sound-layer pilot, preserving voice limits, gesture unlock, mute and lifecycle. Evaluate perceived quality and loading/CPU cost. No Payback asset reuse. Do not automatically increase download size or reintroduce rejected oscillator prototypes.

AOB's combat-first direction remains the authoritative priority. Reese presentation and weapon integration are present; the dedicated combat README is only a reservation, so no inference of full authoritative combat completion follows from a folder name or old plan. Payback's missing native split prevents evidence-backed advice on its shooting, NPC or mission algorithms. Use only transferable lessons: separate visual feedback from simulation, bind cosmetic effects to real gameplay state, preserve controlled player response, and benchmark the active combat workload. Continue the separately approved player-combat milestone before broad ops/NPC expansion if still current.

### 9. Recommended next work — decision candidates only

| Order | Candidate | Benefit | Effort / risk | Test and acceptance |
| --- | --- | --- | --- | --- |
| 0 | Read-only baseline and deployment asset-manifest audit | High decision value | Low | Confirm actual release SHA, duplicate URL payload, startup stages and actual-render frame samples. No code change if existing tools suffice. |
| 1 | Correct opt-in frame attribution if needed | High decision value | Low-medium | Rendered vs RAF sample consistency; pause/startup excluded or labeled; observer overhead measured. Preserve accepted gameplay. |
| 2 | Narrow offline/public deduplication | Up to 33.96 MB potential file payload avoided | Low-medium; reference/alias risk | Every logical selection still works; offline checksum/readiness preserved; deployed manifest byte count before/after; no owner source deletions. |
| 3 | Controlled material pilot | Potentially high visual benefit | Medium | Same authored asset, camera/day/night; visual owner review; compare GPU/frame times, no collision/traffic changes. |
| 4 | Static geometry block batching pilot | Potentially high only if static draw/vertex bottleneck proven | Medium-high | Same world, positions, colliders and appearance; profile vertices/draws/p95 and visible transitions; avoid pop. |
| 5 | Startup critical path optimization | Moderate/high if alternative or non-essential loads dominate | Medium | Real first playable world, both characters remain available; repeat cold/warm; lamps/NPC behavior unchanged. |
| 6 | Additional quality scaling/material compression work | Conditional | Medium | Benchmark one asset group or quality mode; protect quality settings, mip/filtering, offline decoding and visual fidelity. |
| Defer | Engine migration, full deferred renderer, custom assets/registry/streaming architecture or dense simulation changes | Unproven | Very high | Not authorized; only reconsider with measured evidence and explicit owner decision. |

Perform any future game implementation under a separately approved smallest-scope plan. Deploy a Vercel preview for each implementation only; await owner visual/functional confirmation before subsequent stages. This document is authorized for direct commit to main, but no deployment or production/game-code change is authorized by this audit.

### 10. Evidence index (pinned commit)

- Active route and district: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/routes/game.tsx ; https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/world/districts.ts
- North Heights route, opt-in metrics and bootstrap: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/routes/north-heights-preview.tsx#L201-L216 and #L251-L327
- Active renderer, settings, steps, visibility, boot/lifecycle: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/experiments/north-heights-city-8.ts#L124-L167 and #L342-L354, #L523-L578, #L782-L890, #L1188-L1425
- Static material buckets: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/experiments/north-heights-reconstruction-001.ts#L136-L157 and #L226-L295, #L518-L597
- Character appearance pooling: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/experiments/north-heights-pedestrian-characters-001.ts#L49-L100 and #L163-L201
- NPC manifest: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/experiments/north-heights-pedestrian-asset-manifest-002.ts
- Vehicle visuals and collision: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/experiments/north-heights-sedan-traffic-009.ts ; https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/physics/rapier-world.ts
- Current block-local policy: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/traffic/nh012-block-traffic.ts ; https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/experiments/north-heights-pedestrian-block-traffic.ts
- Frame collector/browser: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/performance/world-opt-001-browser.ts ; https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/game/performance/world-opt-001-collector.ts
- Offline manifest and cache: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/scripts/offline003-package-game.mjs#L33-L78 ; https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/src/lib/offline-game.ts#L254-L300
- Previous DDD history: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/documentations/DDD/GTD-NH-OPT-011-North-Heights-Optimization-Decommission-2026-10-27.md ; https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/documentations/Development/GTD-WORLD-OPT-003-DDD-Decommission-2026-10-29.md
- Product direction: https://github.com/kuzivakwashetembo8/AOB/blob/698e0b0366f44ba7a2591a8b15e95821f6543282/documentations/AOB-Combat-First-Direction-Addendum-2026-11-26.md

Conclusion: AOB's active simulation and geometry architecture is ahead of a generic recommendation to implement LOD, pools, block residency and simplified collisions. Payback 3 provides concrete motivation to audit asset allocation and introduce tightly controlled material/rendering and telemetry improvements. The strongest quantified opportunity is public asset byte duplication, and the strongest technical uncertainty is the actual game render/simulation frame budget. Resolve both with small, reversible evidence-driven steps, not an engine rewrite.

## Appendix A — Exact redundant public-asset inventory

Complete set derived from the pinned Git tree. Paths share the listed Git blob SHA, establishing identical stored payload bytes. Bytes indicate the redundant file payload if retaining one byte copy per group, not guaranteed deployed savings. Preserve intentional catalog names, owner originals, and offline references; this is not a deletion list.

| Identical public paths | Git blob SHA | Redundant bytes |
| --- | --- | ---: |
| `public/assets/surfaces/brick/brk-01-warm-red.webp`; `public/brick-wall-image.webp` | `7a6d9bfd8730f852c55d439ffe01a622bba5d1dc` | 639,570 |
| `public/assets/surfaces/render/rnd-01-smooth-painted-exterior.webp`; `public/assets/surfaces/render/rnd-10-earth-pigmented-mineral.webp` | `9067003ac1e1d29949672afc73da301246fedb13` | 610,166 |
| `public/Glass 1.webp`; `public/assets/surfaces/glass/gls-01.webp` | `63e28510351276f89779059ba4d0cc31f3fe14a9` | 1,130,340 |
| `public/Glass 10.webp`; `public/assets/surfaces/glass/gls-10.webp` | `2199b0905106b90eadadbe28f168f4b95a08fe62` | 1,110,404 |
| `public/Glass 2.webp`; `public/assets/surfaces/glass/gls-02.webp` | `2bf577e231def28f8b4f58edf8a2cbdd4996c249` | 1,146,512 |
| `public/Glass 3.webp`; `public/assets/surfaces/glass/gls-03.webp` | `56f7be1b468f103b2ceecbb9226e1d00feab4834` | 1,128,766 |
| `public/Glass 4.webp`; `public/assets/surfaces/glass/gls-04.webp` | `18fdc7ffeb99b17686512614c90059925b06009e` | 1,092,460 |
| `public/Glass 5.webp`; `public/assets/surfaces/glass/gls-05.webp` | `51c15e0c190761361a1d962198fc26ad2adff449` | 1,087,504 |
| `public/Glass 6.webp`; `public/assets/surfaces/glass/gls-06.webp` | `90029f12d85c3f55cea6df0e0bf255bdfc3f9310` | 1,189,218 |
| `public/Glass 7.webp`; `public/assets/surfaces/glass/gls-07.webp` | `1f2c8b0f99c0f357a875da98431ae0a97150fc85` | 1,098,142 |
| `public/Glass 8.webp`; `public/assets/surfaces/glass/gls-08.webp` | `f02a9dc208631ba4880cdc4c4d3c4b67182f2a30` | 1,105,606 |
| `public/Glass 9.webp`; `public/assets/surfaces/glass/gls-09.webp` | `3e19c18c115cadfcbd348e7dd9dc1d639fe2cb29` | 1,117,930 |
| `public/Wood 1.webp`; `public/assets/surfaces/wood/wood-01-natural-horizontal.webp` | `9005c8590e8ac3936704023f0875cae1274bd42b` | 2,133,064 |
| `public/Wood 10.webp`; `public/assets/surfaces/wood/wood-10-charred-dark.webp` | `8eb77654895a06c519446a051eea69a84361fa7a` | 1,958,836 |
| `public/Wood 2.webp`; `public/assets/surfaces/wood/wood-02-dark-stained-horizontal.webp` | `433cf30ec340413f7952a1b075b574257446c805` | 2,030,940 |
| `public/Wood 3.webp`; `public/assets/surfaces/wood/wood-03-weathered-grey.webp` | `4aacef5d08eaba487ee7efc22856ceca91ef6aa4` | 2,358,220 |
| `public/Wood 4.webp`; `public/assets/surfaces/wood/wood-04-rustic-barn.webp` | `8e7353ccca6cb4f6694ef4629a86bebb9c41ef8d` | 2,752,364 |
| `public/Wood 5.webp`; `public/assets/surfaces/wood/wood-05-vertical-timber.webp` | `2ed6e12416320bb00eb6f2102e9543f12796eab6` | 1,973,698 |
| `public/Wood 6.webp`; `public/assets/surfaces/wood/wood-06-painted-white.webp` | `5c262f412d35b74d6967f9af188d3665607a1ad2` | 1,830,226 |
| `public/Wood 7.webp`; `public/assets/surfaces/wood/wood-07-pastel-painted.webp` | `7cf7ed496a83d8f7cb3159040c8612ee012efc65` | 2,008,394 |
| `public/Wood 8.webp`; `public/assets/surfaces/wood/wood-08-reclaimed-mixed.webp` | `20ee6d6936f98972499e0bb16483a69479db7b15` | 2,591,310 |
| `public/Wood 9.webp`; `public/assets/surfaces/wood/wood-09-premium-timber.webp` | `49a3205cc995141c994e62e207de068448d58ef7` | 1,870,360 |
| **Total (22 groups)** | | **33,964,030** |

The Git tree comparison establishes duplicate file bytes, not identical visual intent. In particular, the two render-finish aliases must not be collapsed at the catalog-semantic level without verifying that the labels and selections remain independently valid.
