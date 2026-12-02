# Caraspace Warfare implementation plan

**Status:** Proposed for review. **Scope:** One North Heights mission in AOB. **Working baseline:** The North Heights Caraspace feature branch and its visually accepted single-Shell prototype. Before implementation, record the current branch head and the accepted P-19 first-person handling revision. Keep the gun-sounds branch independent. Preview and merge each require their own authorization.

## Mission and narrative

Reese authenticated a perimeter order when Finch HQ was being evacuated. The system later certified the convoy as clear while occupants remained inside. The Shells still enforce the order under Reese's signature. Finch calls him back to retrieve the survivors and the original manifest. Inside HQ, Finch shows him that several listed passengers never boarded. Reese must authorize the loading bay from inside and take responsibility for the replacement evacuation order. After the crossing, Finch identifies the next lead: the original evacuation was certified before its scheduled departure.

| Phase | Player objective | Completion condition |
| --- | --- | --- |
| Approach | Start outside the zone and cross Commerce Way on foot. | Reese crosses the marked entry from outside the block. |
| HQ | Reach Finch and confirm the survivor manifest. | The player completes the HQ interaction. |
| Boarding | Authorize the loading bay and get the manifest aboard two existing vehicles. | Every assigned occupant has a confirmed seat and both vehicles are staged. |
| Checkpoint | Lead the convoy toward Civic Avenue. The barrier cycles after the first car crosses. Reopen it for Finch's car. | Both registered vehicles and all manifest occupants cross the eastern boundary. |
| Aftermath | Hear Finch confirm the evacuation and flag the timestamp discrepancy. | Mission complete once, with pressure ending at the boundary. |

Use six survivors as a narrative target. Set the final count after checking usable seats in the four existing passenger vehicle candidates, including both driver seats, Reese, and Finch. Use two confirmed-compatible vehicles and reserve them for the mission. Add a bus only as a separate decision if verified seating cannot support the approved cast. If NPC passenger seating or a second controlled vehicle needs new runtime support, prove those capabilities before scripting the convoy.

## Zone and encounters

Use the existing NH-010 projection, where screen X is X + 320 and screen Y is 320 − Z. The proposed zone is block NH-04-06, bounded by Meridian Boulevard (X = 0), Civic Avenue (X = 64), Exchange Street (Z = −128), and Commerce Way (Z = −64). Finch HQ at (46.002, −94.18) is the mission center, and its authored entrance at (46.002, −77.2355) is the destination. The current spawn at (47.4, −73.2) falls inside the zone. Use (7, −40) as the initial exterior spawn candidate and snap it to confirmed walkable terrain outside the perimeter. Validate building clearance, road clearance, camera orientation, and the route to the HQ entrance in the actual scene. Apply this spawn only to this mission so existing North Heights and Diane entry behavior keep their existing entry points.

| Encounter | Allocation | Player-facing behavior |
| --- | --- | --- |
| Commerce Way entry | 2 Shells | Introduce the warning, activation cue, and a clear opening to advance. |
| Finch HQ | 2 Shells | Pressure the approach and later the boarding window. Keep lobby, lift, survivor paths, and bay trigger usable. |
| Civic Avenue exit | 2 Shells | Hold the final checkpoint during the barrier event and break contact after the convoy crosses. |

Maintain six authored slots and target two to three active in normal play. Use explicit sector boundaries, visibility checks, and readable transitions. Reuse embedded low-ready, aim, run, crouch, and reload clips after verifying the exact names in the AOB GLB. Start with state transitions for hold, warn, engage, recover, and return. Keep individual actions local to the actor's assigned sector. Build interiors and elevated roles can be reviewed after doors reopen. The first slice uses existing exterior geometry.

## Implementation work packages

| Package | Files or integration points | Work and gate |
| --- | --- | --- |
| Baseline | `src/game/experiments/north-heights-city-8.ts`, `src/game/character/north-heights-caraspace.ts`, both Caraspace assets under `public/GLBs/Characters/` | Inventory asset sizes, sockets, clips, current lifecycle and the accepted P-19 revision. Capture the standalone preview as the visual comparison. |
| Zone and map | Proposed `src/game/experiments/north-heights-caraspace-zone.ts`, existing `north-heights-map-data-010.ts` and `src/ui/hud/north-heights-map-010.tsx` | Keep boundary, HQ, entry, exterior spawn and exit coordinates in one mission definition. Add a phase-aware overlay to the existing map. Feed it low-frequency runtime state. |
| Actor and rendering | Existing `src/game/character/north-heights-caraspace.ts` and North Heights scene lifecycle | Reuse the Babylon asset container and prop attachment. Share source mesh data/materials and keep skeleton and animation state per active actor. Load each file once per scene, activate only the relevant slots, and release all instances, events and pending loads on teardown. Preserve local Draco decoder configuration. |
| Mission state | Proposed `src/game/experiments/north-heights-caraspace-warfare.ts`, existing North Heights scene and route | Own phase transitions, registered occupants, reserved vehicle IDs, checkpoint gate, progress snapshots and restart behavior in the mission runtime. Make interaction and crossing events idempotent. Keep React presentation behind the existing runtime bridge. |
| HQ and evacuation | Existing Finch HQ/lift integration, North Heights traffic runtime and vehicle registry | Reuse HQ access and the traffic system's existing vehicle associations. Survey a clear loading-bay location. Prototype seat assignment and Finch's second vehicle, then connect boarding and convoy crossing. Gate progress on actual occupants and vehicle crossings. |
| Encounters | Caraspace actor, North Heights scene and existing combat interfaces | First verify coordinated activation, movement and animation with presentation only. Add game-only hit/reaction behavior after the existing combat interface and P-19 baseline are accepted. Keep damage, health and restart logic in the runtime. Gun sounds are a later integration when that branch is available. |

## Failure, restart, and scope

Checkpoint at the exterior start and, if checkpoint plumbing supports it, immediately before the convoy departs. A restart restores mission-owned actors, occupants, vehicle reservations and barrier state together. Vehicle loss, a stranded occupant, or a loading failure must yield an explicit retry or restart path. A blocked Finch vehicle must surface a recovery objective instead of advancing silently. On completion or exit, remove mission actors and release vehicle reservations, queued events and geometry handles. Keep the mission and the standalone single-Shell verification entry selectable independently while validating both.

## Verification and delivery

- **Geometry and objectives:** Verify entry and exit crossings, spawn outside the zone, reachable HQ entrance, loading bay clearance, both vehicle paths, all passengers counted, and end-of-zone disengagement. Test reverse crossings and repeated triggers.
- **Actor and assets:** Verify six authored slots, the active cap, one load per asset per scene, independent animation playback, centered grips, no duplicate asset files, and clean teardown after leaving and re-entering. Use the accepted assets and keep them out of the app-shell precache.
- **Gameplay regressions:** Exercise normal Reese movement, camera modes and weapon handling, Finch HQ lift interactions, existing Diane progression, traffic associations, and leaving or restarting mid-phase. Run TypeScript and the relevant North Heights, player, vehicle and offline tests before the full repository build.
- **Browser performance:** Capture an empty-zone baseline and the busiest encounter with identical settings and camera paths. Record browser/device, frame-time percentiles, active skeletons, draw calls and asset requests. Confirm against an agreed target-device frame budget before expanding the encounter.
- **Review gates:** Approve the zone/spawn and two-vehicle proof first, then the playable escort and final checkpoint. Use an authorized feature-branch Vercel preview for gameplay and log review. Document observed limitations before requesting merge approval.
