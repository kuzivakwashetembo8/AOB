import {describe,it,expect,vi} from "vitest";
import {AssetContainer,FreeCamera,NullEngine,Scene,Vector3} from "@babylonjs/core";
import {createNorthHeightsSedanTraffic009} from "@/game/experiments/north-heights-sedan-traffic-009";
import {NH012TrafficSimulator} from "@/game/traffic/nh012-traffic-simulator";
import {FLEET_VEHICLES,type FleetVehicle} from "@/game/vehicles/nh-fleet-vehicles";
import type {CybertruckView} from "@/game/vehicles/cybertruck-glb";

// Use a real Babylon hierarchy with lightweight test geometry instead of
// decoding eight source GLBs in a CPU-only test. Source fidelity is separately
// verified by the exact-byte fleet tests.
vi.mock("@/game/vehicles/cybertruck-glb",async importOriginal=>{
 const actual=await importOriginal<typeof import("@/game/vehicles/cybertruck-glb")>();
 const {TransformNode,MeshBuilder}=await import("@babylonjs/core");
 return {...actual,instantiateFleetVehicle:(scene:Scene,_source:AssetContainer,name:string,model:FleetVehicle):CybertruckView=>{
  const anchor=new TransformNode(name,scene);
  const mesh=MeshBuilder.CreateBox(name+":test-geometry",{size:1},scene);
  mesh.parent=anchor;
  return {anchor,wheelbase:model.wheelbase,track:model.track,radius:model.radii[0]??.35,
   setWheelPose(){},dispose(){anchor.dispose(false,false);}};
 }};
});
describe("North Heights traffic render-only diagnostic",()=>{
 it("keeps the eight admitted sources, candidates and logical poses while hiding their Babylon mesh hierarchies",()=>{
  const sim=new NH012TrafficSimulator(0,120125,undefined,true);
  sim.updateBlockTraffic({x:0,z:0});
  expect(sim.population).toBe(8);
  const engineA=new NullEngine(),engineB=new NullEngine();
  const sceneA=new Scene(engineA),sceneB=new Scene(engineB);
  const sources=(scene:Scene)=>new Map(FLEET_VEHICLES.map(model=>[model.id,new AssetContainer(scene)] as const));
  const a=createNorthHeightsSedanTraffic009(sceneA,sim.graph,sources(sceneA));
  const b=createNorthHeightsSedanTraffic009(sceneB,sim.graph,sources(sceneB),undefined,false);
  try{
   for(let tick=0;tick<2;tick++){
    const snapshot=sim.snapshot(),before=JSON.stringify(snapshot);
    const on=a.update(snapshot,new Set()),off=b.update(snapshot,new Set());
    expect(on.sourceGLBs).toBe(8);expect(off.sourceGLBs).toBe(8);
    expect(off.vehicles3D).toBe(on.vehicles3D);expect(off.resident).toBe(on.resident);
    expect(JSON.stringify(sim.snapshot())).toBe(before);
    for(const agent of snapshot.agents){
     const normal=sceneA.getTransformNodeByName("nh-fleet:"+agent.id)!;
     const hidden=sceneB.getTransformNodeByName("nh-fleet:"+agent.id)!;
     expect(normal.isEnabled()).toBe(true);expect(hidden.isEnabled()).toBe(false);
     expect(normal.getChildMeshes().every(m=>m.isEnabled())).toBe(true);
     expect(hidden.getChildMeshes().every(m=>!m.isEnabled())).toBe(true);
     expect(hidden.position.asArray()).toEqual(normal.position.asArray());
     expect(hidden.rotationQuaternion?.asArray()).toEqual(normal.rotationQuaternion?.asArray());
    }
    sim.step();
   }
  }finally{a.dispose();b.dispose();sceneA.dispose();sceneB.dispose();engineA.dispose();engineB.dispose();}
 });
 it("refreshes stationary camera rotation and keeps the same authority on a culled frame",()=>{
  const sim=new NH012TrafficSimulator(0,120125,undefined,true);
  sim.updateBlockTraffic({x:0,z:0});
  const engine=new NullEngine(),scene=new Scene(engine);
  const sources=new Map(FLEET_VEHICLES.map(model=>[model.id,new AssetContainer(scene)] as const));
  const renderer=createNorthHeightsSedanTraffic009(scene,sim.graph,sources);
  try{
   const agent=sim.agents[0]!;
   const camera=new FreeCamera("orbit",new Vector3(agent.x,13,agent.z-10),scene);
   scene.activeCamera=camera;camera.setTarget(new Vector3(agent.x,13,agent.z));scene.updateTransformMatrix(true);
   const snapshot=sim.snapshot();const first=renderer.update(snapshot,new Set(),camera);
   expect(renderer.update(snapshot,new Set(),camera)).toBe(first);
   camera.setTarget(new Vector3(agent.x,13,agent.z-20));scene.updateTransformMatrix(true);
   const rotated=renderer.update(snapshot,new Set(),camera);
   expect(rotated).not.toBe(first);
   expect(rotated.resident).toBe(first.resident);
   expect(sim.tick).toBe(snapshot.tick);expect(sim.population).toBe(snapshot.count);
  }finally{renderer.dispose();scene.dispose();engine.dispose();}
 });

});

it("reuses only matching model and paint at block handoff and releases retired meshes",()=>{
 const sim=new NH012TrafficSimulator(0,120125,undefined,true);
 sim.updateBlockTraffic({x:0,z:0});
 const engine=new NullEngine(),scene=new Scene(engine);
 const sources=new Map(FLEET_VEHICLES.map(model=>[model.id,new AssetContainer(scene)] as const));
 const renderer=createNorthHeightsSedanTraffic009(scene,sim.graph,sources,undefined,true,true,true);
 const snapshot=sim.snapshot(),agent=snapshot.agents[0]!;
 const step=(tick:number,id:string,paintId=agent.paintId)=>{
   const agents=id?[{...agent,id,paintId,x:agent.x+tick}]:[];
   renderer.update({...snapshot,agents,tick,count:agents.length},new Set());
 };
 try{
  step(0,"a");
  const first=scene.getTransformNodeByName("nh-fleet:a")!;
  step(1,"");expect(first.isEnabled()).toBe(false);
  step(2,"b");expect(scene.getTransformNodeByName("nh-fleet:b")).toBe(first);
  expect(first.position.x).toBeCloseTo(agent.x+2);
  step(3,"c","#DEAD00");expect(scene.getTransformNodeByName("nh-fleet:c")).not.toBe(first);
  expect(first.isEnabled()).toBe(false);
  renderer.dispose();expect(first.isDisposed()).toBe(true);
 }finally{scene.dispose();engine.dispose();}
});

it("skips hidden traffic before creating views, preserves edge cars and reacts on a stationary tick",()=>{
 const sim=new NH012TrafficSimulator(0,120125,undefined,true);
 sim.updateBlockTraffic({x:0,z:0});
 const engine=new NullEngine(),scene=new Scene(engine);
 const sources=new Map(FLEET_VEHICLES.map(model=>[model.id,new AssetContainer(scene)] as const));
 const renderer=createNorthHeightsSedanTraffic009(scene,sim.graph,sources);
 const snapshot=sim.snapshot(),agent=snapshot.agents[0]!;
 const at=(radius:number,pin=false)=>renderer.update(snapshot,new Set(),undefined,
   {x:agent.x-radius,z:agent.z},pin?new Set([agent.id]):new Set(),60);
 const view=()=>scene.getTransformNodeByName("nh-fleet:"+agent.id);
 try{
  at(75);
  expect(view()).toBeNull();
  renderer.update(snapshot,new Set(),undefined,{x:agent.x-75,z:agent.z},new Set(),124);
  expect(view()?.isEnabled()).toBe(true);
  at(75);expect(view()?.isEnabled()).toBe(false);
  at(75,true);expect(view()?.isEnabled()).toBe(true);
  at(64);expect(view()?.isEnabled()).toBe(true);
  expect(sim.snapshot()).toEqual(snapshot);
 }finally{renderer.dispose();scene.dispose();engine.dispose();}
});

// Exercise repeated block handoffs over 30 simulated minutes. This runs on
// the null engine with proxy meshes and cannot establish phone frame rate.
it("bounds live and retired vehicle views across 36,000 traffic ticks",()=>{
 const sim=new NH012TrafficSimulator(0,120125,undefined,true);
 const engine=new NullEngine(),scene=new Scene(engine);
 const sources=new Map(FLEET_VEHICLES.map(model=>[model.id,new AssetContainer(scene)] as const));
 const renderer=createNorthHeightsSedanTraffic009(scene,sim.graph,sources,undefined,true,true,true);
 const excluded=new Set<string>(),pinned=new Set<string>();
 let excess=0,peak=0;
 try{
  for(let tick=0;tick<36000;tick++){
   const point={x:47+Math.sin(tick*.004)*128,z:-73+Math.cos(tick*.004)*128};
   sim.updateBlockTraffic(point);
   sim.step();
   const snapshot=sim.snapshot();
   renderer.update(snapshot,excluded,undefined,point,pinned,60);
   // One mesh per test view, plus at most one retired view per model.
   excess=Math.max(excess,scene.meshes.length-snapshot.agents.length);
   peak=Math.max(peak,scene.meshes.length);
  }
  expect(peak).toBeGreaterThan(0);
  expect(excess).toBeLessThanOrEqual(FLEET_VEHICLES.length);
  renderer.dispose();
  expect(scene.meshes).toHaveLength(0);
 }finally{scene.dispose();engine.dispose();}
},60000);
