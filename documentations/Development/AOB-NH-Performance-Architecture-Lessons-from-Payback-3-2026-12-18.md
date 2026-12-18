# A.O.B. — The Cost of Early Architectural Decisions: Lessons from Payback 3

**Date:** 18 December 2026  
**Audience:** Incoming A.O.B. developers, technical contributors and project leadership  
**Status:** Development history and engineering orientation; not a new implementation authorization  
**Scope:** North Heights, Age of Abundance (A.O.B.)

## 1. Why this document exists

A developer joining A.O.B. should understand not only what the project is building, but why a relatively small playable district has become difficult to run. The current performance problems did not arise from one bad car, one large file, one developer or one isolated task. They arose as a sequence of individually useful decisions accumulated without sufficient attention to how their costs would interact as the game grew.

North Heights is the first playable district of a much more ambitious original city. Its purpose is to demonstrate a believable urban world with traffic, pedestrian activity, tall buildings, accessible spaces and reliable player movement. We must be honest about the distance between that goal and our current performance. The city is already sufficiently small that its present difficulty is a warning about the way we are building the world, not an inevitable consequence of its scale.

This record is intended to preserve that lesson. It is not a retrospective search for someone to blame, a reason to lower our visual ambition, or a proposal to reproduce another game's design.

## 2. The disparity: a district versus a much larger playable world

North Heights, as defined in our current generator, occupies a 640 m by 640 m street grid. That is **409,600 square metres, or 0.4096 square kilometres**. It comprises 100 logical blocks arranged in a ten-by-ten grid at 64 m intervals; the current world initialization reports 142 buildings. At a constant 60 km/h, a straight 640 m journey would take about 38 seconds, ignoring obstacles, acceleration and traffic.

This is a district-scale development environment, not yet the full Meridian City. It should provide a manageable foundation upon which more ambitious activity can be built.

The owner has directly played Payback 3 and supplied screenshots of travel through different neighbourhoods, showing traffic, pedestrians, vehicle damage, night lighting, reflective surfaces, varied buildings and distant skylines. The experience reported by the owner is that movement between these environments is much smoother and startup substantially quicker than A.O.B.'s current browser preview.

The separate technical research record measured the supplied Payback 3 base APK at **178,526,775 bytes (178.53 MB, approximately 170.26 MiB)**. The often-used description of a roughly 170 MB game refers to that observed package, which is a base component of a split installation; we have not measured the complete installed footprint. Its exact navigable map area has not been independently established. Consequently, this document does not assign an invented map-size ratio or claim a controlled speed comparison.

| What is known | North Heights | Payback 3 reference |
| --- | --- | --- |
| Geographic extent | 0.4096 km² defined grid | Multiple environments and settlements observed in gameplay; exact area unverified |
| Content/activity | One active district, eight traffic model sources, pedestrians and building systems | Vehicle and pedestrian activity, varied settings and additional gameplay observed by the owner |
| Package size | Complete comparable deployment/download footprint not established | Supplied base APK: 178.53 MB (about 170 MiB); complete installation not established |
| Player experience | Long startup, severe frame delays and a reported browser termination | Smoother, more immediate play in the owner's observations; not instrumented in a matched test |

A native Android game and a browser game are not identical environments. Native software can prepare, store and present resources differently, while a browser must also work within its own loading, execution and memory constraints. Download size, installed size, memory use and the cost of drawing a frame are distinct facts. A compressed file can expand considerably before it can be used. A small package is not proof of good performance, and a large package is not proof of poor performance.

Nevertheless, the disparity matters. A.O.B. cannot treat severe stalling in a 41-hectare district as a normal cost of developing an open world. A much richer perceived world running on the owner's mobile device establishes an important product-level standard. It challenges us to ask why our substantially smaller playable environment demands so much work, rather than to assume that richer scenery must always be slower.

## 3. How reasonable choices became unreasonable together

North Heights began as a reconstruction that placed a complete, consistent city in front of the player. Building the whole street grid, terrain, facades and towers was a practical way to evaluate visual proportions and the urban layout. At that stage, creating everything at once made the district easy to inspect and predictable to develop.

The same decision carried a hidden long-term cost. Every new building detail, floor, window, material and architectural variation contributed to the total amount of city geometry. Grouping similar materials across the city reduced the administrative work of presenting repeated objects, which was a useful optimization. But it also meant that detail belonging to widely separated buildings was treated together. The current reconstruction creates all planned building lots at startup; its shared geometry batches are marked to stay active. They are not divided into independently managed geographic areas. A shortcut that worked well for an early visual demonstration therefore became a poor boundary for a growing playable world.

Physics illustrates the same accumulation. It was reasonable to require solid roads, walkable grounds, walls and functional elevators. It was not necessary for every upper-floor support to be active while the player stood on a street. At the time, providing these surfaces everywhere simplified correctness. As the city acquired many floors, that choice imposed an ongoing cost for spaces that the player was not using.

Traffic introduced a similar question. We deliberately replaced the development sedan with eight higher-quality vehicle sources so streets would feel more believable. Those files were important to the visual goal. But our startup path awaited the whole fleet, and the cost of a vehicle was not just the size of the file: it included preparing it for use and presenting multiple copies during play. Compressing the files addressed only part of that cost. Some early optimized versions even damaged the appearance of the vehicles without solving the broader performance problem, prompting restoration of the higher-quality sources.

The underlying mistake was not wanting a detailed city or eight believable cars. It was allowing an increase in content to become an increase in immediate, recurring work before we had established a disciplined way to decide when that content was actually needed.

We already have encouraging counterexamples within A.O.B. Traffic and pedestrians use player-centred activity limits; vegetation and street lamps have distance-aware presentation, and some decorations are deferred beyond the first playable frame. The experimental upper-floor physics change follows the same logic. These are worthwhile foundations. The problem is that this principle has not been applied consistently to the city itself.

## 4. What the latest measurements tell us

On 18 December 2026, the P1 experimental preview was tested by the owner. The owner reported somewhat more responsive character movement, informally estimating an improvement of about three percent, but the browser exited before the owner could reach a car.

The relevant telemetry from the earlier P0 session and latest P1 session provides a useful distinction:

| Measurement | Earlier P0 | Latest P1 |
| --- | ---: | ---: |
| Startup to reported playable state | 67.13 s | 66.73 s |
| Live collision objects | About 6,110 | About 1,342–1,348 |
| Measured physics processing per rendered frame | 33.77 ms | 14.36 ms |
| Average measured scene-render wall time per frame | 436.23 ms | 426.49 ms |
| Approximate rendered frame rate across the sampled interval | 1.73 FPS | 2.02 FPS |

These were short, different gameplay sessions, not controlled repeated runs with identical position, activity and cache conditions. The numbers are descriptive rather than proof of a precise percentage improvement. The collision reduction is consistent with the intended change and exceeded its allocation goal; the observed physics time also fell considerably. But average scene-render wall time changed much less, and the browser termination prevented full gameplay acceptance. The samples do not establish the cause of that termination.

The last measured P1 window included seven visible vehicles, 2,111 draw submissions and approximately 14.08 million active geometry indices; scene-render wall time averaged about 804 ms per frame. Active indices are a workload indicator, not a count of unique polygons, and the scene-render measurement includes other work such as physics rather than isolating GPU time. A roughly ten-second frame interval was also observed. A different window with no visible cars remained severely slow. These observations caution against attributing the entire problem to traffic, physics or any one material.

The practical conclusion is straightforward: we made one part of the world cheaper to operate, but the complete experience remained expensive. Our sixty-second loading budget was still exceeded; a player could still be unable to reach a vehicle. An optimization cannot be considered a product-level success merely because one internal statistic improves.

## 5. The lesson: a city need not be active everywhere at once

Imagine standing on a real city street. The streets behind nearby buildings are real, but you cannot see most of them. The next neighbourhood matters when you approach it. The skyline in the distance provides a sense of scale without requiring you to inspect every window, interior or pedestrian in it. A believable virtual city should take advantage of the same limitation of human perception.

A.O.B. must separate the fact that a place exists in the world from the need to actively construct, display or simulate its full detail right now. Near places should receive the resources required for convincing movement, collision, lighting and interaction. Approaching places should be prepared gradually. Distant places can retain recognizable silhouettes and continuity at appropriate detail. Unseen places can remain represented by lightweight world data and preserved state until they are needed. The player's experience should remain continuous even as the machine changes what it is working on.

This is the general principle of world streaming and distance-based detail management. It is consistent with the owner's observations in Payback 3 and with our research finding that its assets distinguish different representations and collision data. The supplied base APK did not contain the native engine binary; the research did not establish its exact streaming policy. We therefore adopt the general engineering lesson, not a claim to know or copy its internal implementation.

For A.O.B., the logic is more important than the terminology. If adding ten new blocks requires ten new blocks of detailed work at all times, the city will become slower with every expansion. If the active workload is determined principally by where the player is and what they need to experience, a much larger world can be supported without its total size automatically determining the cost of each moment of play. This is a design objective, not a guarantee of unlimited scalability.

The existing 100-block North Heights grid gives us an obvious place to investigate this principle. It does not establish which region size, loading distance or technical implementation is best. Those decisions belong to measured, separately approved engineering work.

## 6. What every new A.O.B. developer should take from this

Performance is a condition of a feature being usable, not a cosmetic stage postponed until the game is complete. A feature is not finished merely because it looks correct in isolation. It must remain usable when ordinary gameplay puts it beside all the other accepted features.

Before changing the city, a vehicle, the character system or a new interaction, developers should be able to explain: Does this work need to happen before the first playable moment? Must it continue when the player is nowhere near it? Does the work increase with the entire city's size or only with relevant activity? What happens when the player leaves and returns? How will we know that the feature is not causing slower movement, longer startup or unstable memory usage on the actual target mobile device?

Developers should preserve original visual assets and gameplay behavior, establish a baseline, test one meaningful change at a time, and compare equivalent startup and play conditions. Both cold and warm starts matter. Sustained walking, driving, turns, repeated journeys and building entry matter more than an attractive still screenshot. A successful experiment must improve the player's experience without trading away correct collisions or visible quality unnecessarily. Distinguish a measurable subsystem improvement from an accepted gameplay improvement.

The loading screen and telemetry are instruments for identifying these problems, not just decorative interfaces. They were created because the project needs evidence of where time goes rather than assumptions about what is heavy. Each new decision should make the resulting cost easier to understand, measure and control.

The objective is not to turn Age of Abundance into Payback 3. A.O.B. has its own geography, art direction, characters, gameplay systems and ambitions. The reference demonstrates why we should not accept poor performance as the price of ambition. Our obligation is to develop an independent architecture that supports our own world on our own target platforms.

## 7. Position going forward

The present state is recoverable. We have learned from decisions that were appropriate for small demonstrations but insufficient for a growing game. We should not discard useful systems simply because the overall experience remains slow. Nor should we continue to polish individual resources while the city still asks the machine to do unnecessary work.

The long-term objective is a responsive, believable, continuous Meridian City where adding content does not automatically impose its full cost on every player in every location. North Heights must become the proof that we can achieve that foundation.

**Do not mistake the amount of content a world contains for the amount of content a player needs at any given moment. That distinction should inform every architectural decision we make from here.**

## Evidence and further reading

- Current experimental reconstruction, P1 deployment revision: [North Heights grid, building construction and shared geometry](https://github.com/kuzivakwashetembo8/AOB/blob/d0cc5433fde30b5d2b3579552e9375a0290948d8/src/game/experiments/north-heights-reconstruction-001.ts) and [runtime initialization](https://github.com/kuzivakwashetembo8/AOB/blob/d0cc5433fde30b5d2b3579552e9375a0290948d8/src/game/experiments/north-heights-city-8.ts).
- [Payback 3 comprehensive technical analysis, 16 December 2026](https://github.com/kuzivakwashetembo8/AOB/blob/main/documentations/AOB-PB3-RESEARCH-001-Comprehensive-Technical-Analysis-2026-12-16.md), including the base APK inventory, measured package size, separate resource representations, research boundaries and limits of inference. The report resides on main at the time of writing; no proprietary source, assets or native engine implementation are reproduced here.
- Experimental telemetry: P0 baseline revision [348e9318](https://github.com/kuzivakwashetembo8/AOB/commit/348e9318d112d7c2a1d5251e4ea43856f4c44796), Vercel deployment `dpl_7Nwo5bMDNtarRZF7Uq9ntpQjuuH5`; P1 candidate revision [d0cc5433](https://github.com/kuzivakwashetembo8/AOB/commit/d0cc5433fde30b5d2b3579552e9375a0290948d8), Vercel deployment `dpl_CjoaLUsPYyMx98P7oFE3MJFu64yR`. The observations above are from historical runtime log samples and owner reports, not a fabricated or matched benchmark.
- Owner-supplied gameplay observations and screenshots, 18 December 2026, showing travel in Payback 3 and the comparative experience of the current A.O.B. preview.

This record preserves a learning point and informs future plans. It does not grant authorization to change the engine, change asset quality, implement world streaming, merge experimental work into main or alter gameplay.
