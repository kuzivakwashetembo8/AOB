import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {reeseArmTriangles001} from "../game/character/reese-first-person-arms-001";

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");
describe("FPV-HANDS-001 camera-space arm geometry",()=>{
 it("keeps only complete triangles with dominant arm skinning",()=>{
  const joints=[1,0,0,0,1,0,0,0,1,0,0,0, 8,0,0,0,8,0,0,0,8,0,0,0];
  const weights=[1,0,0,0,1,0,0,0,1,0,0,0, 1,0,0,0,1,0,0,0,1,0,0,0];
  expect(reeseArmTriangles001([0,1,2,3,4,5,0,1,3],joints,weights,new Set([1])))
   .toEqual([0,1,2]);
 });
 it("normalizes joint weights and rejects degenerate or detached triangles",()=>{
  const joints=[4,0,0,0,4,0,0,0,4,0,0,0];
  const weights=[75,25,0,0,20,80,0,0,100,0,0,0];
  expect(reeseArmTriangles001([0,1,2,0,2,2],joints,weights,new Set([4])))
   .toEqual([]);
  expect(reeseArmTriangles001([0,1,2],joints,weights,new Set([4]),.2))
   .toEqual([0,1,2]);
 });
 it("keeps third-person geometry untouched and never allocates another weapon",()=>{
  const arms=read("src/game/character/reese-first-person-arms-001.ts");
  const player=read("src/game/character/reese-player-001.ts");
  expect(arms).toContain("mesh.makeGeometryUnique()");
  expect(arms).toContain("mesh.setIndices(filtered)");
  expect(arms).toContain("source.instantiateModelsToScene");
  expect(arms).toContain("solveReeseCameraArm001");
  expect(player).toContain("createReeseFirstPersonArms001(scene,source,scale)");
  expect(player).toContain("firstPersonArms?.dispose()");
  expect(player).toContain('root.parent=firstPersonMount');
  expect(player).toContain('root.parent=weaponMount');
  expect(arms).not.toContain("createReeseWeapon001(");
 });
 it("keeps the canonical character asset and 70-animation contract",()=>{
  const player=read("src/game/character/reese-player-001.ts");
  expect(player).toContain('REESE_PLAYER_PATH_001="/GLBs/Characters/Reese.glb"');
  expect(player).toContain("REESE_PLAYER_EXPECTED_ANIMATIONS_001=70");
 });
});
