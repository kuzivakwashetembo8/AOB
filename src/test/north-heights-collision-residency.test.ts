import {describe,expect,it,vi} from "vitest";
import {NullEngine,Scene} from "@babylonjs/core";
import {NorthHeightsFloorResidency,upperFloorBoxes,type UpperFloorPlan} from "@/game/experiments/north-heights-collision-residency";
import {createNorthHeightsWalk005,northHeightsUpperFloorPlan005} from "@/game/experiments/north-heights-physics-005";
import {buildNorthHeightsReconstruction,northHeightsGround} from "@/game/experiments/north-heights-reconstruction-001";
import {FINCH_START_005} from "@/game/experiments/north-heights-finch-intro-005";
import {finchFloorRing004,finchShaft004} from "@/game/experiments/north-heights-finch-elevator-structure-004";
import {createNorthHeightsBuildingLifts019} from "@/game/experiments/north-heights-building-lifts-019";
import {northHeightsBuildingShaft019} from "@/game/experiments/north-heights-building-lift-plan-019";
import type {BuildingSpec} from "@/game/world-generation/schema";

const synthetic:UpperFloorPlan={id:"tower",baseY:.8,floorHeight:3.1,floors:53,
 parts:[{x:0,z:0,halfX:4,halfZ:4,yaw:0},{x:8,z:0,halfX:3,halfZ:4,yaw:Math.PI/3}]};
const at=(floor:number)=>({x:0,y:.8+(floor-1)*3.1+.07+.92,z:0});

// NullEngine owns the actual meshes/geometry. jsdom has no Canvas2D, so stub
// only the decorative glass texture's pixel painting, not Rapier or geometry.
function headlessCity(scene:Scene){
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({
  createLinearGradient:()=>({addColorStop:()=>{}}),fillRect:()=>{},
 } as unknown as CanvasRenderingContext2D);
 try{return buildNorthHeightsReconstruction(scene,true);}
 finally{canvas.mockRestore();}
}

describe("NH P1 exact upper-floor collision residency",()=>{
 it("preserves transform parity, rotation, thickness and Finch ring holes",()=>{
  const lot:BuildingSpec={id:FINCH_START_005.buildingId,seed:"test",archetype:"podium-tower",
   position:{x:46.002,y:11.27,z:-94.18},yawRadians:0,
   overrides:{width:22.669,depth:33.889,floors:53,floorHeight:3.1}};
  const plan=northHeightsUpperFloorPlan005(lot),shaft=finchShaft004(lot)!;
  const parts=finchFloorRing004(lot.position.x,lot.position.z,22.669-.6,33.889-.6,shaft);
  for(let f=2;f<=53;f++){
   const expected=parts.map(p=>({position:{x:p.x,y:northHeightsGround(lot.position.x,lot.position.z)+.8+(f-1)*3.1,z:p.z},
    halfExtents:{x:p.width/2,y:.07,z:p.depth/2},yaw:0}));
   expect(upperFloorBoxes(plan,f)).toEqual(expected);
  }
  const rotated:BuildingSpec={...lot,id:"generic",yawRadians:Math.PI/3,overrides:{width:8,depth:12,floors:8,floorHeight:3.2}};
  const box=upperFloorBoxes(northHeightsUpperFloorPlan005(rotated),4)[0]!;
  expect(box).toEqual({position:{x:rotated.position.x,y:northHeightsGround(rotated.position.x,rotated.position.z)+.8+3*3.2,z:rotated.position.z},
   halfExtents:{x:(8-.6)/2,y:.07,z:(12-.6)/2},yaw:Math.PI/3});
  expect(upperFloorBoxes(plan,1)).toEqual([]);
 });
 it("pins lift endpoints, keeps every swept floor, batches commits and releases after grace",()=>{
  let now=0,active=0,commits=0;
  const r=new NorthHeightsFloorResidency([synthetic],()=>{
   active++;return {dispose(){active--;}};
  },()=>{commits++;},()=>{throw Error("unexpected");},()=>now);
  expect(r.prepare(at(1))).toBe(true);
  const initial=r.stats.residentGroups;
  expect(initial).toBeLessThan(4);
  expect(r.pinLift("tower",1,53)).toBe(true);
  expect(r.stats.pinnedGroups).toBe(3);
  const afterPin=commits;
  for(let i=0;i<10;i++)expect(r.prepare(at(1))).toBe(true);
  expect(commits).toBe(afterPin);
  now=3000;
  expect(r.prepare({x:400,y:1,z:400})).toBe(true);
  expect(r.stats.residentGroups).toBe(3);
  expect(r.finishLift(at(53))).toBe(true);
  expect(r.stats.pinnedGroups).toBe(0);
  expect(active).toBe(r.stats.residentGroups*synthetic.parts.length);
  // A fast downward sweep must not skip any potentially supporting floor.
  expect(r.prepare(at(53),at(1))).toBe(true);
  expect(r.stats.residentGroups).toBe(52);
  now+=2500;
  expect(r.prepare({x:400,y:1,z:400})).toBe(true);
  expect(r.stats.residentGroups).toBe(0);
  expect(active).toBe(0);
  r.dispose();r.dispose();expect(active).toBe(0);
 });
 it("acquires whole groups or rolls back and refuses unsafe movement",()=>{
  let active=0,attempts=0;
  const commit=vi.fn(),onError=vi.fn();
  const r=new NorthHeightsFloorResidency([synthetic],()=>{
   if(++attempts===2)throw Error("allocation failed");
   active++;return {dispose(){active--;}};
  },commit,onError);
  expect(r.pinLift("tower",1,53)).toBe(false);
  expect(active).toBe(0);expect(r.stats.residentGroups).toBe(0);
  expect(onError).toHaveBeenCalledTimes(1);expect(commit).not.toHaveBeenCalled();
  expect(r.prepare(at(2))).toBe(false);expect(attempts).toBe(2);
  r.dispose();
 });
 it("reduces real North Heights allocations, keeps ground and high-floor support, and returns safely",async()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  let baseline:Awaited<ReturnType<typeof createNorthHeightsWalk005>>|null=null;
  let candidate:Awaited<ReturnType<typeof createNorthHeightsWalk005>>|null=null;
  try{
   const city=headlessCity(scene);
   baseline=await createNorthHeightsWalk005(scene,city.lotSpecs,FINCH_START_005.spawn);
   candidate=await createNorthHeightsWalk005(scene,city.lotSpecs,FINCH_START_005.spawn,{residentUpperFloors:true});
   const residency=candidate.floorResidency!;
   expect(baseline.staticCollisionCounts!.upper_floor).toBeGreaterThan(4500);
   expect(candidate.upperFloorPlan).toEqual(baseline.upperFloorPlan);
   console.info("[NH-P1-TEST] Generated-city collision counts",JSON.stringify({baseline:baseline.physics.world.colliders.len(),candidate:candidate.physics.world.colliders.len(),baselineUpper:baseline.staticCollisionCounts!.upper_floor,candidateUpper:candidate.staticCollisionCounts!.upper_floor}));
   expect(candidate.physics.world.colliders.len()).toBeLessThanOrEqual(baseline.physics.world.colliders.len()*.5);
   for(const category of ["exterior","ground","shaft","roof"] as const)
    expect(candidate.staticCollisionCounts![category]).toBe(baseline.staticCollisionCounts![category]);
   expect(candidate.surfaceCount).toBe(baseline.surfaceCount);
   // Identical spawn ground support using actual Rapier world and controller.
   baseline.physics.commitStaticCollisionTopology();
   candidate.physics.commitStaticCollisionTopology();
   for(let i=0;i<30;i++){
    const input={x:0,z:0,speed:0,dt:1/60,jump:false};
    const a=baseline.step(input),b=candidate.step(input);
    expect(b.position.y).toBeCloseTo(a.position.y,3);
    expect(b.grounded).toBe(a.grounded);
   }
   const lot=city.lotSpecs.find(l=>l.id===FINCH_START_005.buildingId)!;
   const plan=northHeightsUpperFloorPlan005(lot),floor=upperFloorBoxes(plan,53)[0]!;
   expect(residency.pinLift(lot.id,1,53)).toBe(true);
   const surface=floor.position.y+floor.halfExtents.y;
   const pose={x:floor.position.x,y:surface+.94,z:floor.position.z};
   expect(residency.prepare(pose)).toBe(true);
   const origin={...pose,y:surface+1.5};
   const oldGround=baseline.physics.probeGround(origin,2);
   const newGround=candidate.physics.probeGround(origin,2);
   expect(newGround?.y).toBeCloseTo(surface,3);
   expect(newGround?.y).toBeCloseTo(oldGround!.y,3);
   candidate.physics.setPlayerPosition(pose);
   expect(residency.finishLift(pose)).toBe(true);
   let result=candidate.step({x:0,z:0,speed:0,dt:1/60,jump:false});
   for(let i=0;i<60;i++)result=candidate.step({x:.1,z:0,speed:1,dt:1/60,jump:false});
   expect(result.grounded).toBe(true);
   expect(result.position.y).toBeGreaterThan(surface+.75);
   expect(result.position.y).toBeLessThan(surface+1.2);
   candidate.reset(FINCH_START_005.spawn.x,FINCH_START_005.spawn.z);
   expect(candidate.physics.playerPosition().y).toBeCloseTo(northHeightsGround(FINCH_START_005.spawn.x,FINCH_START_005.spawn.z)+.075+.92+.18,3);
   expect(candidate.physics.world.colliders.len()).toBeLessThanOrEqual(baseline.physics.world.colliders.len()*.5);
  }finally{candidate?.dispose();baseline?.dispose();scene.dispose();engine.dispose();}
 },30000);
 it("prepares the generic lift before travel and declines it when preparation fails",async()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  let walk:Awaited<ReturnType<typeof createNorthHeightsWalk005>>|null=null;
  let lift:ReturnType<typeof createNorthHeightsBuildingLifts019>|null=null;
  try{
   const city=headlessCity(scene);
   const lot=city.lotSpecs.find(l=>{const s=northHeightsBuildingShaft019(l);return s&&!s.finch&&s.floors>=5;})!;
   const shaft=northHeightsBuildingShaft019(lot)!;
   walk=await createNorthHeightsWalk005(scene,[lot],{x:shaft.x,z:shaft.z},{residentUpperFloors:true});
   const owner=walk.floorResidency!;
   let allow=false;
   lift=createNorthHeightsBuildingLifts019(scene,[lot],northHeightsGround,walk.physics,
    (id,from,to)=>allow&&owner.pinLift(id,from,to));
   let point={x:shaft.x,y:northHeightsGround(shaft.x,shaft.z)+shaft.bottomFloorOffset+.92,z:shaft.z};
   expect(lift.update(point,.05).state?.available).toBe(true);
   expect(lift.requestFloor(lot.id,shaft.floors)).toBe(false);
   allow=true;expect(lift.requestFloor(lot.id,shaft.floors)).toBe(true);
   expect(owner.stats.pinnedGroups).toBeGreaterThan(0);
   let arrived=false;
   for(let i=0;i<300;i++){
    const frame=lift.update(point,.05);
    if(frame.positionOverride)point=frame.positionOverride;
    if(!frame.traveling){arrived=true;break;}
   }
   expect(arrived).toBe(true);
   walk.physics.setPlayerPosition(point);
   expect(owner.finishLift(point)).toBe(true);
   expect(walk.physics.probeGround(point,2)?.y).toBeCloseTo(point.y-.92-.005,1);
  }finally{lift?.dispose();walk?.dispose();scene.dispose();engine.dispose();}
 },30000);
});
