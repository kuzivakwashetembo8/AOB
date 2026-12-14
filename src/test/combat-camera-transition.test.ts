import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {
 advanceCombatCamera,combatCameraBlend,combatCameraEngaged,
 recordCombatCameraShot,resetCombatCamera,
 COMBAT_CAMERA_ENTER_MS,COMBAT_CAMERA_GRACE_MS,COMBAT_CAMERA_RETURN_MS,
} from "../game/camera/combat-camera-transition";

describe("automatic combat camera",()=>{
 it("stays in third person until a successful firearm shot is reported",()=>{
  const idle=advanceCombatCamera(resetCombatCamera(),0,.016,true);
  expect(combatCameraEngaged(idle,0)).toBe(false);
  expect(combatCameraBlend(idle)).toBe(0);
  expect(advanceCombatCamera(idle,1000,1,true)).toEqual(resetCombatCamera());
 });
 it("enters in 100 ms, holds for 250 ms from the shot and returns in 150 ms",()=>{
  expect([COMBAT_CAMERA_ENTER_MS,COMBAT_CAMERA_GRACE_MS,COMBAT_CAMERA_RETURN_MS]).toEqual([100,250,150]);
  let s=recordCombatCameraShot(resetCombatCamera(),1000);
  expect(combatCameraEngaged(s,1000)).toBe(true);
  s=advanceCombatCamera(s,1050,.05,true);
  expect(s.progress).toBeCloseTo(.5);
  expect(combatCameraBlend(s)).toBeCloseTo(.5);
  s=advanceCombatCamera(s,1100,.05,true);
  expect(combatCameraBlend(s)).toBe(1);
  s=advanceCombatCamera(s,1250,.15,true);
  expect(s.progress).toBe(1);
  s=advanceCombatCamera(s,1325,.075,true);
  expect(combatCameraBlend(s)).toBeCloseTo(.5);
  expect(combatCameraEngaged(s,1325)).toBe(true);
  s=advanceCombatCamera(s,1400,.075,true);
  expect(combatCameraEngaged(s,1400)).toBe(false);
  expect(combatCameraBlend(s)).toBe(0);
 });
 it("renews the grace window for each automatic-fire round without changing perspective",()=>{
  let s=recordCombatCameraShot(resetCombatCamera(),1000);
  for(let now=1100;now<=1600;now+=100){
   s=advanceCombatCamera(s,now,.1,true);
   expect(combatCameraBlend(s)).toBe(1);
   s=recordCombatCameraShot(s,now);
  }
  s=advanceCombatCamera(s,1850,.25,true);
  expect(s.progress).toBe(1);
  s=advanceCombatCamera(s,2000,.15,true);
  expect(combatCameraBlend(s)).toBe(0);
 });
 it("reverses a return smoothly on a new semi-automatic shot",()=>{
  let s=recordCombatCameraShot(resetCombatCamera(),1000);
  s=advanceCombatCamera(s,1250,.25,true);
  s=advanceCombatCamera(s,1325,.075,true);
  const previous=combatCameraBlend(s);
  s=recordCombatCameraShot(s,1325);
  expect(combatCameraBlend(s)).toBe(previous);
  s=advanceCombatCamera(s,1350,.025,true);
  expect(combatCameraBlend(s)).toBeGreaterThan(previous);
  expect(combatCameraBlend(s)).toBeLessThan(1);
  s=advanceCombatCamera(s,1375,.025,true);
  expect(combatCameraBlend(s)).toBe(1);
 });
 it("splits the frame across the last-shot deadline rather than snapping on expiry",()=>{
  const start=recordCombatCameraShot(resetCombatCamera(),1000);
  const coarse=advanceCombatCamera(start,1300,.3,true);
  const fine=advanceCombatCamera(advanceCombatCamera(start,1250,.25,true),1300,.05,true);
  expect(coarse.progress).toBeCloseTo(fine.progress);
  expect(coarse.progress).toBeCloseTo(2/3);
 });
 it("cancels on an ineligible context without stale re-entry",()=>{
  let s=recordCombatCameraShot(resetCombatCamera(),1000);
  s=advanceCombatCamera(s,1100,.1,true);
  s=advanceCombatCamera(s,1116,.016,false);
  expect(s).toEqual(resetCombatCamera());
  s=advanceCombatCamera(s,1132,.016,true);
  expect(combatCameraEngaged(s,1132)).toBe(false);
 });
 it("ignores invalid time steps and does not advance on a zero frame",()=>{
  const s=recordCombatCameraShot(resetCombatCamera(),1000);
  expect(advanceCombatCamera(s,1000,0,true)).toEqual(s);
  expect(advanceCombatCamera(s,1000,Number.NaN,true)).toEqual(s);
  expect(advanceCombatCamera(s,1000,-.2,true)).toEqual(s);
 });
 it("uses the successful-shot callback and clears on holstering and input interruption",()=>{
  const runtime=readFileSync("src/game/experiments/north-heights-city-8.ts","utf8");
  expect(runtime).toContain("actor.setCombatShotHandlers(weapon=>{");
  expect(runtime.match(/recordCombatCameraShot\(combatCamera,performance\.now\(\)\)/g)).toHaveLength(1);
  expect(runtime).toContain('if(id==="hand")clearCombatCamera();actor?.setWeapon(id)');
  expect(runtime).toContain("actor?.setCombatHeld(false);\n    clearCombatCamera();");
  expect(runtime).toContain("setUiBlocked(blocked){uiBlocked=blocked;if(blocked)clearKeys();}");
  expect(runtime).toContain("!liftFrame?.cameraCabin&&!genericLiftFrame?.cameraCabin");
  expect(runtime).toContain("!ridingSedanId&&!machineView&&!paused&&!uiBlocked&&!document.hidden");
 });
});
