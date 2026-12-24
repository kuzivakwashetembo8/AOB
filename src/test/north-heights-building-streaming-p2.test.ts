import {buildingRadius,normalizeBuildingRange} from "@/game/renderer/building-range";
import {describe,expect,it,vi} from "vitest";
import {Mesh,NullEngine,Scene} from "@babylonjs/core";
import {buildNorthHeightsReconstruction} from "@/game/experiments/north-heights-reconstruction-001";
import {FINCH_START_005} from "@/game/experiments/north-heights-finch-intro-005";

// Actual generated geometry and thin-instance buffers. Stub only Canvas2D
// reflection painting, as in the P1 generated-world collision test.
function headlessCity(scene:Scene,stream=false,mobile=true){
 const canvas=vi.spyOn(HTMLCanvasElement.prototype,"getContext").mockReturnValue({
  createLinearGradient:()=>({addColorStop:()=>{}}),fillRect:()=>{},
 } as unknown as CanvasRenderingContext2D);
 try{return buildNorthHeightsReconstruction(scene,mobile,stream?FINCH_START_005.spawn:undefined);}
 finally{canvas.mockRestore();}
}
function geometry(scene:Scene,prefix:string){
 const result=new Map<string,Set<string>>();
 for(const mesh of scene.meshes){
  if(!(mesh instanceof Mesh)||!mesh.name.startsWith(prefix))continue;
  const material=mesh.name.slice(prefix.length);
  // Parking stall markings belong to the unchanged ground batch, not buildings.
  if(material==="crosswalk")continue;
  let values=result.get(material);if(!values){values=new Set();result.set(material,values);}
  for(const matrix of mesh.thinInstanceGetWorldMatrices())values.add(Array.from(matrix.m).join(","));
 }
 return result;
}
function indices(scene:Scene,prefix:string){
 return scene.meshes.filter((m):m is Mesh=>m instanceof Mesh&&m.name.startsWith(prefix))
  .reduce((n,m)=>n+m.getTotalIndices()*m.thinInstanceCount,0);
}

describe("NH P2 player-centred building geometry",()=>{
 it("keeps existing saves on Near and bounds the larger windows",()=>{
  expect([undefined,null,"invalid",0,"Near","Extended","Far"].map(v=>buildingRadius(normalizeBuildingRange(v)))).toEqual([1,1,1,1,1,2,3]);
 });
 it("keeps the exact lot map, road meshes, textures, and full-detail material transforms; releases building detail outside the prepared area",()=>{
  const engine=new NullEngine(),baselineScene=new Scene(engine),candidateScene=new Scene(engine);
  try{
   const baseline=headlessCity(baselineScene),candidate=headlessCity(candidateScene,true);
   const stream=candidate.buildingStream!;
   expect(baseline.buildingStream).toBeNull();
   expect(candidate.lotSpecs).toEqual(baseline.lotSpecs);
   expect(candidate.treeLocations).toEqual(baseline.treeLocations);
   expect(candidate.parkingLots).toEqual(baseline.parkingLots);
   expect(candidate.dimensions).toEqual(baseline.dimensions);
   expect(candidate.blocks).toBe(100);
   expect(candidateScene.materials.length).toBe(baselineScene.materials.length);
   const ground=(scene:Scene)=>scene.meshes.filter(m=>!m.name.startsWith("nh-instanced:")&&!m.name.startsWith("nh-p2:")).map(m=>m.name).sort();
   expect(ground(candidateScene)).toEqual(ground(baselineScene));
   expect(stream.stats).toMatchObject({detailBlocks:9,residentBlocks:9,preparedBlocks:0,builds:9,releases:0});
   const initial=stream.stats;
   expect(initial.detailIndices).toBeLessThanOrEqual(baseline.buildingDetailIndices*.3);
   expect(initial.detailIndices).toBe(indices(candidateScene,"nh-p2:detail:"));
   expect(initial.skylineIndices).toBe(indices(candidateScene,"nh-p2:skyline:"));
   expect(initial.skylineIndices).toBe(0);
   expect(candidateScene.meshes.some(m=>m.name.startsWith("nh-p2:skyline:"))).toBe(false);
   expect(initial.detailIndices+initial.skylineIndices).toBeLessThan(baseline.buildingDetailIndices);
   console.info("[NH-P2-TEST] Generated building index counts",JSON.stringify({
    baselineDetail:baseline.buildingDetailIndices,nearDetail:initial.detailIndices,skyline:initial.skylineIndices,
    baselineMeshes:baselineScene.meshes.length,candidateMeshes:candidateScene.meshes.length,
   }));
   const original=geometry(baselineScene,"nh-instanced:"),all=new Map<string,Set<string>>();
   const recordVisible=()=>{
    for(const [name,matrices] of geometry(candidateScene,"nh-p2:detail:")){
     for(const matrix of matrices)expect(original.get(name)?.has(matrix)).toBe(true);
     let set=all.get(name);if(!set){set=new Set();all.set(name,set);}
     for(const matrix of matrices)set.add(matrix);
    }
   };
   recordVisible();
   // No GPU meshes/materials are created by preparing the warm ring.
   const startMeshes=candidateScene.meshes.length,materials=candidateScene.materials.length;
   for(let i=0;i<16;i++){
    const before=stream.stats.builds;stream.update(FINCH_START_005.spawn);
    expect(stream.stats.builds-before).toBeLessThanOrEqual(1);
   }
   expect(stream.stats).toMatchObject({detailBlocks:9,residentBlocks:25,preparedBlocks:16});
   expect(candidateScene.meshes.length).toBe(startMeshes);
   expect(candidateScene.materials.length).toBe(materials);
   // A 3m dead band prevents repeated reallocation at a crossing.
   const warm=stream.stats;
   stream.update({x:66,z:FINCH_START_005.spawn.z},false);
   expect(stream.stats).toEqual(warm);
   stream.update({x:68,z:FINCH_START_005.spawn.z},false);
   expect(stream.stats.detailBlocks).toBe(9);
   expect(stream.stats.builds).toBe(warm.builds); // entering cells already warm
   expect(stream.stats.releases).toBeGreaterThan(warm.releases);
   expect(stream.stats.residentBlocks).toBeLessThanOrEqual(25);
   // Cover the complete grid via bounded 3x3 neighborhoods, including
   // explicit teleports, boundary cells and the real Finch tower. Each
   // original building matrix must appear byte-for-byte in a near batch.
   for(const iz of [0,3,6,9])for(const ix of [0,3,6,9]){
    stream.update({x:-288+64*ix,z:-288+64*iz},false);
    expect(stream.stats.detailBlocks).toBeLessThanOrEqual(9);
    expect(stream.stats.residentBlocks).toBeLessThanOrEqual(25);
    expect(stream.stats.detailIndices).toBe(indices(candidateScene,"nh-p2:detail:"));
    expect(stream.stats.skylineIndices).toBe(indices(candidateScene,"nh-p2:skyline:"));
    recordVisible();
   }
   expect(all.size).toBe(original.size);
   for(const [name,matrices] of original)expect(all.get(name)).toEqual(matrices);
   stream.update(FINCH_START_005.spawn,false);
   expect(stream.stats.detailIndices).toBe(initial.detailIndices);
   expect(stream.stats.skylineIndices).toBe(initial.skylineIndices);
   // Apply distance changes to a stationary player, then shrink and
   // verify that no far cells survive in the submitted detail buffers.
   const center={x:32,z:32};
   stream.update(center,false,1);
   const near=stream.stats;
   stream.update(center,false,2);
   expect(stream.stats.detailBlocks).toBe(25);
   expect(stream.stats.detailIndices).toBeGreaterThan(near.detailIndices);
   stream.update(center,false,3);
   expect(stream.stats.detailBlocks).toBe(49);
   expect(stream.stats.skylineIndices).toBe(0);
   stream.update({x:319,z:319},false);
   expect(stream.stats.detailBlocks).toBe(16);
   stream.update(center,false,1);
   expect(stream.stats.detailBlocks).toBe(9);
   expect(stream.stats.residentBlocks).toBeLessThanOrEqual(25);
   expect(indices(candidateScene,"nh-p2:detail:")).toBe(near.detailIndices);
   const invalid=stream.stats;stream.update({x:NaN,z:0});expect(stream.stats).toEqual(invalid);
   stream.dispose();stream.dispose();
   expect(candidateScene.meshes.some(m=>m.name.startsWith("nh-p2:"))).toBe(false);
   expect(candidateScene.materials.length).toBe(materials);
   expect(stream.stats.residentBlocks).toBe(0);
  }finally{candidateScene.dispose();baselineScene.dispose();engine.dispose();}
 },30000);
});
