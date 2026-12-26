# A.O.B — Sound system audit

Repository baseline: [162598d](https://github.com/kuzivakwashetembo8/AOB/tree/162598d8930dd734fc4537d8e09541a7d3afa9cc).

A.O.B already contains procedural vehicle audio and a radio controller. A unified sound system is required for the wider gameplay experience.

## 1. Player character

| Component | Required sounds |
|---|---|
| Walking | Alternating footsteps |
| Running | Faster, heavier footsteps |
| Sprinting | Footsteps and heavy breathing |
| Jumping | Take-off and landing |
| Falling | Wind resistance |
| Hard landing | Ground impact |
| Idle | Subtle breathing |
| Flight activation | Power activation and acceleration |
| Floating | Continuous low-intensity flight hum |
| High-speed flight | Wind and propulsion |
| Flight deactivation | Power-down sound |
| Clothing | Fabric movement during actions |
| Vehicle boarding | Seat movement and door opening |
| Vehicle exit | Door closing and ground contact |

Footsteps should vary by asphalt, pavement, grass, concrete, tiles, wood and metal.

## 2. Vehicles

| Vehicle | Audio profile |
|---|---|
| Tesla Cybertruck | Electric motor whine |
| BMW M4 Competition | Turbocharged inline-six |
| Lamborghini Revuelto | V12 hybrid |
| Lamborghini Temerario | Twin-turbo V8 hybrid |
| Dodge HP | Performance engine, variant to verify |
| Land Rover Defender | Utility SUV engine |
| Range Rover Sport | SUV engine, variant to verify |
| Toyota Hilux | Pickup engine |
| Ford Mustang | Performance engine, variant to verify |
| Four-door sedan | Standard combustion engine |
| Hatchback | Compact combustion engine |
| Renault Kangoo | Commercial vehicle engine |
| Taxi | Passenger vehicle engine |

Each applicable vehicle requires ignition, idle, shutdown, acceleration, deceleration, revving, gear transitions, exhaust, tyre rolling and skidding, hard braking, horn, door opening and closing, suspension movement, road surface transitions, vehicle-to-vehicle and vehicle-to-building collisions, high-speed wind, cabin acoustics and radio playback. Electric vehicles should not produce conventional combustion or exhaust sounds.

[Existing vehicle audio modules](../src/game/audio/vehicle) contain RPM estimation, gear-like transitions, engine load and procedural sound generation foundations.

## 3. Weapons

| Weapon | Required sounds |
|---|---|
| P-19 | Distinct pistol discharge |
| MPX-9 | Rapid automatic discharge |
| M4A1 | Distinct rifle discharge |

Each weapon should support firing, equipping, holstering, magazine removal and insertion, empty-magazine clicks, mechanical action, shell casings, projectile impacts and environmental reverberation. Gunfire should differ indoors, outdoors and at a distance.

[Weapon registry](../src/game/weapons/gun-inspection-registry-001.ts)

## 4. Pedestrians and NPCs

The repository contains 60 numbered pedestrian character assets alongside named character models.

| Component | Required sounds |
|---|---|
| Pedestrian walking | Spatial footsteps |
| Pedestrian running | Accelerated footsteps |
| Pedestrian groups | Background conversation |
| Nearby NPCs | Contextual speech |
| Frightened pedestrians | Gasps, screams and panic |
| Injured NPCs | Pain reactions |
| Finch | Character-specific dialogue |
| Reese | Character-specific dialogue |
| Voight | Character-specific dialogue |
| Mission characters | Scripted conversations |

Reaction sounds should be linked to corresponding gameplay states when implemented.

## 5. North Heights environmental sounds

| Component | Required sounds |
|---|---|
| City streets | Distant urban ambience |
| Road traffic | Passing vehicles and engine noise |
| Intersections | Braking, acceleration and occasional horns |
| Pedestrian crossings | Crossing signals, where applicable |
| Residential areas | Quiet neighbourhood ambience |
| Commercial areas | Conversations and commercial activity |
| Trees | Leaves rustling in the wind |
| Green spaces | Birds and insects |
| Rooftops | Elevated wind noise |
| Night-time environment | Reduced traffic and nocturnal ambience |
| Parking areas | Vehicle movement and reflected engine sounds |

Environmental audio should transition naturally across North Heights rather than playing one city-wide loop.

## 6. Weather and atmosphere

| Weather condition | Required sounds |
|---|---|
| Clear | Light wind and natural ambience |
| Partly cloudy | Variable wind |
| Overcast | Subdued environmental ambience |
| Rain | Rainfall, puddle splashes and wet-road tyre noise |
| Thunderstorm | Heavy rain, thunder and strong wind |

Include rain striking vehicle roofs and windows, and reduced rainfall volume indoors. The existing precipitation module explicitly operates without audio.

[Atmosphere source](../src/game/atmosphere)

## 7. Buildings and interiors

| Component | Required sounds |
|---|---|
| Building entrances | Door movement |
| Glass doors | Sliding or mechanical movement |
| Elevators | Motor, movement and stopping |
| Elevator doors | Opening and closing |
| Elevator keypad | Button feedback |
| Elevator arrival | Floor arrival chime |
| Office spaces | Ventilation and subtle office ambience |
| Corridors | Reverberating footsteps |
| Parking garages | Echoes and ventilation |
| Lobby areas | Spacious interior ambience |
| Air conditioning | Low-frequency background hum |

General building lifts and Finch HQ should share an audio implementation.

## 8. Finch HQ

| Location or component | Required sounds |
|---|---|
| Ground-floor lobby | Reception ambience |
| Glass elevator | Mechanical hum and arrival chime |
| Floor 3 café | Café ambience |
| Espresso machine | Grinding, brewing and steam |
| Café counter | Cups, utensils and counter activity |
| Pantry | Sink and appliance sounds |
| Meeting room | Quiet enclosed-room ambience |
| Floor 53 office | Computer equipment and ventilation |
| Finch interactions | Spoken dialogue |
| The Machine | Electronic notification signature |

Café equipment is modelled; interactive appliance behaviour requires implementation or verification.

[Finch HQ café component definitions](../src/game/experiments/finch-hq-floor3-program-024.ts)

## 9. Missions

Level 001 — Diane:

| Event | Required sounds |
|---|---|
| Receiving an assignment | Mission notification |
| Finch briefing | Voice dialogue |
| Locating Diane | Objective confirmation |
| Following Diane | Subtle suspense soundtrack |
| Observing the meeting | Contextual conversation |
| Being spotted | Detection warning |
| Mission failure | Failure cue |
| Returning to Finch | Objective confirmation |
| Reporting findings | Reese and Finch dialogue |
| Mission completion | Completion soundtrack |

[Level 001 mission source](../src/game/experiments/level001-diane-007.ts)

## 10. Physics and collisions

| Component | Required sounds |
|---|---|
| Metal impacts | Metallic collision |
| Concrete impacts | Heavy impact |
| Glass impacts | Glass strike or breakage, if supported |
| Wood impacts | Dull impact |
| Vehicle scraping | Friction and metal scraping |
| Character collisions | Body impact |
| Kerb contact | Tyre and suspension impact |
| Falling objects | Material-specific impact |
| Destruction | Debris and structural damage, when implemented |

Impact volume and intensity should depend on collision velocity and material.

## 11. Upcoming opponent soldiers

| Component | Required sounds |
|---|---|
| Robotic walking | Mechanical footsteps |
| Robotic running | Accelerated mechanical movement |
| Joint articulation | Servo motors |
| Head rotation | Subtle mechanical movement |
| Enemy detection | Electronic alert |
| Target acquisition | Recognition cue |
| Flight activation | Propulsion startup |
| Hovering | Continuous propulsion hum |
| Aerial pursuit | High-intensity propulsion |
| Weapon handling | Mechanical equipment sounds |
| Weapon discharge | Weapon-specific effects |
| Receiving damage | Metallic impacts and electrical sparks |
| Malfunction | Electrical distortion |
| Destruction | Mechanical collapse |
| Shutdown | Power-down sequence |

Prospective requirements for foot and sky soldiers, not confirmation of integration into the audited build.

## 12. User interface

| Component | Required sounds |
|---|---|
| Main menu | Menu soundtrack |
| Play button | Selection confirmation |
| Pause and resume | Transition cue |
| Settings | Selection feedback |
| Map opening and closing | Interface transition |
| Weapon selection | Equipment feedback |
| Interaction button | Confirmation |
| Notifications | Alert |
| Loading completion | Readiness cue |
| Invalid action | Rejection cue |

Continuous movement controls should not produce repetitive button sounds.

## 13. Music and radio

The repository contains Watchamacallit.mp3 and a radio controller. The station registry is empty; the controller uses the local MP3 as fallback music. The complete system should accommodate vehicle music, station switching, menu music, mission soundtracks, combat music and smooth transitions.

[Existing radio implementation](../src/game/audio/radio)

## Recommended sound system architecture

Centralized audio engine with separate mixer channels rather than independent audio players per object.

Shared services:
- 3D spatial positioning
- Audio source pooling
- Distance attenuation
- Indoor/outdoor acoustics
- Priority management
- Offline asset cache
- Pause and resume
- Performance telemetry

## Implementation priority

| Phase | Scope | Priority |
|---|---|---|
| 1 | Central audio engine and mixer | Critical |
| 2 | Player footsteps, jumping and flight | Critical |
| 3 | Vehicle-specific sounds and traffic | Critical |
| 4 | Weapons and collision effects | High |
| 5 | City ambience and weather | High |
| 6 | Buildings, elevators and Finch HQ | High |
| 7 | Opponent soldiers | High |
| 8 | Dialogue and mission audio | Medium |
| 9 | Music, radio and interface polish | Medium |

Mobile performance and offline constraints:
- One shared Web Audio context for gameplay effects.
- Configurable simultaneous sound source limit.
- Prioritize nearby and gameplay-critical sounds.
- No permanent individual audio graph for every pedestrian or vehicle.
- Reusable decoded audio buffers.
- Offline availability of essential effects.
- Automatic suspension when paused or backgrounded.
- CPU, memory and frame-rate measurements with audio enabled and disabled.

**Audit limitation:** The complete repository tree and selected relevant source modules were inspected. Runtime events have not been exhaustively traced and existing audio has not been tested in live gameplay. Proposed sound behaviours may require additional gameplay implementation. This document records requirements, not implemented audio features.
