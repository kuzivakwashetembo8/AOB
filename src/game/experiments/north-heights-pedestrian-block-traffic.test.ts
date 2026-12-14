import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import type {BuildingSpec} from "@/game/world-generation/schema";
import {NorthHeightsPedestrianSimulator001} from "./north-heights-pedestrian-simulator-001";
import {pedestrianBlockZone,pedestrianCrossingClear,PED_BLOCK_ACTIVE,PED_BLOCK_TRANSITION,PED_BLOCK_TOTAL}
 from "./north-heights-pedestrian-block-traffic";
import type {PedAgent001} from "./north-heights-pedestrian-simulator-001";
import type {PedBlockZone} from "./north-heights-pedestrian-block-traffic";

const building=(id:string,x:number,z:number):BuildingSpec=>({
 id,seed:id,archetype:"residential",yawRadians:0,position:{x,y:0,z},
 overrides:{width:10,depth:12,floors:3,floorHeight:3.1},
});
const buildings=[building("A",24,24),building("B",40,24),building("C",88,24),building("D",104,24)];
const start={x:32,z:32},next={x:96,z:32};
const local=()=>new NorthHeightsPedestrianSimulator001(buildings,[],true);
const step=(sim:NorthHeightsPedestrianSimulator001,player:{x:number;z:number},ticks:number)=>{
 for(let i=0;i<ticks;i++){
   sim.updateBlockTraffic(player);sim.step(.05);
   expect(sim.population).toBeLessThanOrEqual(PED_BLOCK_TOTAL);
   expect(new Set(sim.agents.map(a=>a.appearanceId)).size).toBe(sim.population);
 }
};
const routeLocal=(a:PedAgent001,zone:PedBlockZone)=>a.route.slice(a.segment).every((id,i,rest)=>
 zone.graph.nodes.has(id)&&(i===0||zone.graph.links.get(rest[i-1]!)?.some(e=>e.to===id)));

describe("Block-local pedestrian traffic",()=>{
 it("uses only existing sidewalk, park, door and zebra edges in the current block and approaches",()=>{
   const sim=local(),zone=pedestrianBlockZone(sim.graph,start);
   expect(sim.population).toBe(0);
   expect(zone.graph.nodes.size).toBeLessThan(sim.graph.nodes.size/3);
   expect(zone.graph.crossings).toBeGreaterThan(0);
   for(const [from,links] of zone.graph.links)for(const edge of links){
     expect(zone.graph.nodes.has(edge.to)).toBe(true);
     expect(sim.graph.links.get(from)?.some(e=>e.to===edge.to&&e.kind===edge.kind)).toBe(true);
   }
   expect(pedestrianBlockZone(sim.graph,{x:65,z:32},zone)).toBe(zone);
   expect(pedestrianBlockZone(sim.graph,{x:68,z:32},zone).ix).toBe(zone.ix+1);
   step(sim,start,80);
   expect(sim.population).toBe(PED_BLOCK_ACTIVE);
   const ids=new Set(sim.agents.map(a=>a.id));
   const speeds=new Set(sim.agents.map(a=>a.speed));
   expect(speeds.size).toBeGreaterThan(4);
   let movement=0;
   for(let i=0;i<1000;i++){
     sim.updateBlockTraffic(start);sim.step(.05);
     expect(sim.population).toBeLessThanOrEqual(PED_BLOCK_ACTIVE);
     expect(sim.agents.every(a=>routeLocal(a,zone))).toBe(true);
     for(const a of sim.agents)if(ids.has(a.id))movement=Math.max(movement,a.distanceTraveled);
   }
   expect(sim.routeFailures).toBe(0);
   expect(movement).toBeGreaterThan(10);
 });
 it("waits for a prepared valid rig and never moves an unpresented pedestrian",()=>{
   const sim=local();
   let failed=0;
   for(let i=0;i<12;i++){sim.updateBlockTraffic(start,()=>"pending");sim.step(.05);}
   expect(sim.population).toBe(0);
   sim.updateBlockTraffic(start,id=>{failed=id;return "failed";});
   sim.setPresentationAdmission(()=>false);
   step(sim,start,80);
   expect(sim.population).toBe(PED_BLOCK_ACTIVE);
   expect(sim.agents.some(a=>a.appearanceId===failed)).toBe(false);
   expect(sim.agents.every(a=>a.distanceTraveled===0)).toBe(true);
   sim.setPresentationAdmission(()=>true);
   step(sim,start,25);
   expect(sim.agents.some(a=>a.distanceTraveled>.2)).toBe(true);
 });
 it("preserves shared edge poses and retires exclusive actors in a bounded handoff",()=>{
   const sim=local();step(sim,start,80);
   const old=pedestrianBlockZone(sim.graph,start),zone=pedestrianBlockZone(sim.graph,next);
   const links=[...old.graph.links].flatMap(([from,edges])=>edges.map(e=>({from,...e})))
     .filter(e=>e.kind==="sidewalk"&&e.length>6);
   const shared=links.find(e=>zone.graph.links.get(e.from)?.some(n=>n.to===e.to))!;
   const exclusive=links.find(e=>!zone.graph.links.get(e.from)?.some(n=>n.to===e.to))!;
   expect(shared).toBeDefined();expect(exclusive).toBeDefined();
   const place=(a:PedAgent001,e:typeof shared)=>{
     const p=sim.graph.nodes.get(e.from)!,q=sim.graph.nodes.get(e.to)!;
     a.route=[e.from,e.to];a.segment=0;a.progress=e.length*.4;
     a.x=p.x+(q.x-p.x)*.4;a.z=p.z+(q.z-p.z)*.4;a.state="walk";
     a.avoidOffset=0;a.avoidTarget=0;
     a.destination=e.to;
   };
   const a=sim.agents[0]!,retired=sim.agents[1]!;
   place(a,shared);place(retired,exclusive);
   const pose={x:a.x,z:a.z,progress:a.progress};
   sim.updateBlockTraffic(next);
   expect(sim.agents.some(p=>p.id===a.id)).toBe(true);
   expect(a).toMatchObject(pose);
   expect(sim.agents.some(p=>p.id===retired.id)).toBe(true);
   step(sim,next,90);
   expect(sim.agents.some(p=>p.id===retired.id)).toBe(false);
   expect(sim.population).toBeLessThanOrEqual(PED_BLOCK_ACTIVE);
   expect(sim.agents.every(p=>routeLocal(p,zone))).toBe(true);
 });
 it("does not accumulate remote crowds or repeat nearby/recent appearances through rapid block changes",()=>{
   const sim=local(),seen=new Set<string>(),recent:number[]=[];
   for(const player of [start,{x:-288,z:-288},{x:288,z:288},{x:-160,z:160},
     {x:160,z:-160},next,{x:-288,z:288},{x:288,z:-288}]){
     const zone=pedestrianBlockZone(sim.graph,player);
     for(let i=0;i<32;i++){
       sim.updateBlockTraffic(player);sim.step(.05);
       expect(sim.population).toBeLessThanOrEqual(PED_BLOCK_TOTAL);
       expect(sim.agents.filter(a=>!routeLocal(a,zone)).length).toBeLessThanOrEqual(PED_BLOCK_TRANSITION);
       expect(new Set(sim.agents.map(a=>a.appearanceId)).size).toBe(sim.population);
       for(const a of sim.agents)if(!seen.has(a.id)){
         expect(recent).not.toContain(a.appearanceId);
         seen.add(a.id);recent.push(a.appearanceId);
         if(recent.length>16)recent.shift();
       }
     }
   }
   expect(seen.size).toBeGreaterThan(16);
   step(sim,{x:288,z:-288},100);
   expect(sim.population).toBeLessThanOrEqual(PED_BLOCK_ACTIVE);
 });
 it("waits for approaching vehicles before entering a zebra and continues an already admitted crossing",()=>{
   const from={x:0,z:-6},to={x:0,z:6};
   const car={x:-15,z:0,heading:Math.PI/2,speed:6,length:4.8};
   expect(pedestrianCrossingClear(from,to,[car])).toBe(false);
   expect(pedestrianCrossingClear(from,to,[{...car,heading:-Math.PI/2}])).toBe(true);
   expect(pedestrianCrossingClear(from,to,[{...car,x:0,speed:0}])).toBe(false);
   expect(pedestrianCrossingClear(from,to,[{...car,heading:-Math.PI/2,speed:-6}])).toBe(false);
   expect(pedestrianCrossingClear(from,to,[{...car,x:-40}])).toBe(true);
   const sim=local();sim.updateBlockTraffic(start);
   const zone=pedestrianBlockZone(sim.graph,start);
   const crossing=[...zone.graph.links].flatMap(([from,edges])=>edges.map(e=>({from,...e})))
     .find(e=>e.kind==="crossing")!;
   const a=sim.agents[0]!,p=sim.graph.nodes.get(crossing.from)!;
   a.route=[crossing.from,crossing.to];a.segment=0;a.progress=0;a.x=p.x;a.z=p.z;a.state="walk";
   sim.setCrossingAdmission(()=>false);
   sim.step(.05);
   expect(a.state).toBe("wait");expect(a.progress).toBe(0);
   sim.setCrossingAdmission(()=>true);sim.step(.05);
   expect(a.state).toBe("cross");expect(a.progress).toBeGreaterThan(0);
   const progress=a.progress;
   sim.setCrossingAdmission(()=>false);sim.step(.05);
   expect(a.progress).toBeGreaterThan(progress);
 });
 it("wires prepared appearances, presented-only hulls and bounded inactive rigs into the district",()=>{
   const city=readFileSync("src/game/experiments/north-heights-city-8.ts","utf8");
   const renderer=readFileSync("src/game/experiments/north-heights-pedestrian-characters-001.ts","utf8");
   expect(city).toContain("pedestrians.updateBlockTraffic(player,pedestrianCharacters.prepareAppearance)");
   expect(city).toContain("pedestrians.setPresentationAdmission(id=>pedestrianCharacters?.isPresented(id)??false)");
   expect(city).toContain("pedestrianCharacters?.isPresented(a.id)");
   expect(renderer).toContain("blockLocal?(mobile?4:8)");
   expect(renderer).toContain("blockLocal||releasedThisFrame<maxReleasesPerFrame");
   expect(renderer).toContain("if(frame%90===0||(blockLocal&&releasedThisFrame>0))prune()");
 });
});
