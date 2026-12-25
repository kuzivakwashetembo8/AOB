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
  expect(roadForces(front,car,.05).bump).toBe(true);
  expect(roadForces(both,front,.05).bump).toBe(true);
  expect(roadForces(both,both,.05).bump).toBe(false);
  expect(roadForces({...front,id:"two"},car,.05).bump).toBe(false);
  expect(roadForces({...front,signedSpeedMps:0},car,.05).bump).toBe(false);
  expect(new Set(Object.values(roadMix).map(p=>p.hz)).size).toBe(4);
});

it("separates braking, turning, overrun and wind from creeping and reverse acceleration",()=>{
  expect(roadForces({...car,braking:1},car,.05).slip).toBe(1);
  expect(roadForces({...car,heading:.06},car,.05).slip).toBeGreaterThan(0);
  expect(roadForces({...car,heading:2*Math.PI},car,.05).slip).toBe(0);
  expect(roadForces({...car,signedSpeedMps:-5,braking:1,throttle:0},car,.05).slip).toBe(0);
  expect(roadForces({...car,throttle:0},car,.05).lift).toBe(true);
  expect(roadForces({...car,signedSpeedMps:1,braking:1},car,.05)).toMatchObject({wind:0,slip:0});
  expect(roadForces({...car,signedSpeedMps:10.4},car,.05).wind).toBe(1);
});
