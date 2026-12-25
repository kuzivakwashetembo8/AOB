import {expect,it} from "vitest";
import {fleetTone,fleetTones,roadForces,roadMix} from "./fleet-sound";
import {FLEET_VEHICLES} from "../../vehicles/nh-fleet-vehicles";
import type {VehicleAudioTelemetry021} from "./vehicle-audio-model-021";

const car:VehicleAudioTelemetry021={id:"one",x:0,y:0,z:0,heading:0,
  signedSpeedMps:9,throttle:1,braking:0,isPlayer:true,front:"asphalt",rear:"asphalt"};

it("matches regular and mission IDs and keeps the EV exhaust silent",()=>{
  expect(new Set(Object.values(fleetTones).map(p=>JSON.stringify(p))).size).toBe(13);
  for(const {id} of FLEET_VEHICLES)expect(fleetTone(id)).not.toBe(fleetTones.sedan);
  expect(fleetTone("gtd-veh009-mercer-land-rover-defender")).toBe(fleetTones.defender);
  expect(fleetTone("gtd-traffic-taxi-014")).toBe(fleetTones.taxi);
  expect(fleetTone("gtd-traffic-kango-015")).toBe(fleetTones.kango);
  expect(fleetTone("gtd-traffic-hatchback-013")).toBe(fleetTones.hatchback);
  expect(fleetTone("cybertruck").send).toBe(0);
  expect(fleetTone("cybertruck").pipe).toBe(0);
  expect(fleetTone("unknown")).toBe(fleetTones.sedan);
});

it("detects each axle once, ignoring a change of car and stationary contacts",()=>{
  const front={...car,front:"pavement"} as const;
  const both={...front,rear:"pavement"} as const;
  expect(roadForces(front,car).bump).toBe(true);
  expect(roadForces(both,front).bump).toBe(true);
  expect(roadForces(both,both).bump).toBe(false);
  expect(roadForces({...front,id:"two"},car).bump).toBe(false);
  expect(roadForces({...front,signedSpeedMps:0},car).bump).toBe(false);
  expect(new Set(Object.values(roadMix).map(p=>p.hz)).size).toBe(4);
});

it("keeps road effects independent of hard braking and sharp turns",()=>{
  expect(roadForces({...car,braking:1,heading:.6},car)).toEqual(roadForces(car,car));
  expect(roadForces({...car,throttle:0},car).lift).toBe(true);
  expect(roadForces({...car,signedSpeedMps:1,braking:1},car)).toMatchObject({wind:0});
  expect(roadForces({...car,signedSpeedMps:10.4},car).wind).toBe(1);
});
