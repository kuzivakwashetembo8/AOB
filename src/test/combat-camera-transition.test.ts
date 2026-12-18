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
 it("enters on P-19 equip alone and stays first person across trigger releases and reloads",()=>{
  let s=resetCombatCamera();
  expect(combatCameraEngaged(s,1000,true)).toBe(true);
  s=advanceCombatCamera(s,1050,.05,true,true);
  expect(combatCameraBlend(s)).toBeCloseTo(.5);
  s=advanceCombatCamera(s,1100,.05,true,true);
  expect(combatCameraBlend(s)).toBe(1);
  // No shot callbacks at all, including the time needed for the full reload.
  s=advanceCombatCamera(s,6000,4.9,true,true);
  expect(combatCameraBlend(s)).toBe(1);
  expect(combatCameraEngaged(s,6000,true)).toBe(true);
  expect(s.shotUntilMs).toBe(0);
 });
 it("returns immediately into the 150 ms blend on P-19 holster or weapon switch",()=>{
  let s=recordCombatCameraShot(resetCombatCamera(),1000);
  s=advanceCombatCamera(s,1100,.1,true,true);
  expect(s.shotUntilMs).toBe(0);
  s=advanceCombatCamera(s,1175,.075,true,false);
  expect(combatCameraBlend(s)).toBeCloseTo(.5);
  expect(combatCameraEngaged(s,1175,false)).toBe(true);
  s=advanceCombatCamera(s,1250,.075,true,false);
  expect(s).toEqual(resetCombatCamera());
  expect(combatCameraEngaged(s,1250,false)).toBe(false);
 });
 it("reverses a partial P-19 return on re-equipping without jumping the camera",()=>{
  let s=advanceCombatCamera(resetCombatCamera(),1100,.1,true,true);
  s=advanceCombatCamera(s,1175,.075,true,false);
  expect(s.progress).toBeCloseTo(.5);
  s=advanceCombatCamera(s,1200,.025,true,true);
  expect(s.progress).toBeCloseTo(.75);
  s=advanceCombatCamera(s,1225,.025,true,true);
  expect(s.progress).toBe(1);
 });
 it("respects context exclusions even when the P-19 remains equipped",()=>{
  let s=advanceCombatCamera(resetCombatCamera(),1100,.1,true,true);
  s=advanceCombatCamera(s,1116,.016,false,true);
  expect(s).toEqual(resetCombatCamera());
  s=advanceCombatCamera(s,1216,.1,true,true);
  expect(s.progress).toBe(1);
 });
 it("uses rifle shot callbacks, P-19 equipment and existing input interruption hooks",()=>{
  const runtime=readFileSync("src/game/experiments/north-heights-city-8.ts","utf8");
  expect(runtime).toContain("actor.setCombatShotHandlers(weapon=>{");
  expect(runtime).toContain('if(weapon!=="p19"&&combatCameraEligible())combatCamera=recordCombatCameraShot');
  expect(runtime).toContain('actor?.equippedWeapon==="p19"');
  expect(runtime).toContain("if(wasP19||equippedP19())combatCamera={...combatCamera,shotUntilMs:0}");
  expect(runtime).toContain("if(wasCombat)setCameraAt(walk.physics.playerPosition(),0,false)");
  expect(runtime.match(/recordCombatCameraShot\(combatCamera,performance\.now\(\)\)/g)).toHaveLength(1);
  expect(runtime).toContain('if(id==="hand"&&!wasP19)clearCombatCamera();');
  expect(runtime).toContain("actor?.setCombatHeld(false);\n    clearCombatCamera();");
  expect(runtime).toContain("setUiBlocked(blocked){uiBlocked=blocked;if(blocked)clearKeys();}");
  expect(runtime).toContain("!liftFrame?.cameraCabin&&!genericLiftFrame?.cameraCabin");
  expect(runtime).toContain("!ridingSedanId&&!machineView&&!paused&&!uiBlocked&&!document.hidden");
 });
 it("preloads the single P-19 animated viewmodel before gameplay and samples before revealing it",()=>{
  const runtime=readFileSync("src/game/experiments/north-heights-city-8.ts","utf8");
  const actor=readFileSync("src/game/character/reese-player-001.ts","utf8");
  const model=readFileSync("src/game/character/p19-first-person-viewmodel.ts","utf8");
  expect(runtime).toContain("const pistolReady=actor.preloadP19Viewmodel()");
  expect(runtime.indexOf("await pistolReady;")).toBeLessThan(runtime.indexOf('status("North Heights WALK physics ready'));
  expect(actor.match(/loadP19FirstPersonViewmodel\(scene\)/g)).toHaveLength(1);
  expect(actor).toContain("if(!p19LoadPromise)");
  expect(actor).toContain('!(id==="p19"&&firstPersonActive)');
  expect(actor).toContain("weaponRoots.p19?.setEnabled(false);\n  if(!p19Viewmodel)return;");
  expect(actor).toContain("p19Viewmodel.sample(p19Magazine.phase,p19Magazine.elapsed);\n   p19Viewmodel.attach(mount);");
  expect(model).toContain("clip.goToFrame(READY * fps)");
 });
});
