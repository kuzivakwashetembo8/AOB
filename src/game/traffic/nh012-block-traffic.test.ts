import {describe,expect,it} from "vitest";
import {NH012TrafficSimulator} from "./nh012-traffic-simulator";
import {buildNorthHeightsTrafficGraph012} from "./nh012-lane-network";
import {nh012BlockZone,NH012_BLOCK_CARS,NH012_BLOCK_TOTAL,NH012_TRANSITION_CARS} from "./nh012-block-traffic";
import {FLEET_VEHICLES,fleetPaint,fleetVehicle} from "@/game/vehicles/nh-fleet-vehicles";
import {sedanFleetAudit009} from "./nh009-sedan-only-policy";

const start={x:32,z:32};
const next={x:96,z:32};
const graph=buildNorthHeightsTrafficGraph012();
function local(){
  return new NH012TrafficSimulator(0,120125,graph,true);
}
function run(sim:NH012TrafficSimulator,player:{x:number;z:number},steps:number,pin:string|null=null){
  for(let i=0;i<steps;i++){
    sim.updateBlockTraffic(player,pin);
    sim.step();
    expect(sim.population).toBeLessThanOrEqual(NH012_BLOCK_TOTAL);
  }
}
function within(sim:NH012TrafficSimulator,zone:ReturnType<typeof nh012BlockZone>){
  return sim.agents.every(a=>zone.edges.has(a.edgeId)&&
    (!a.connectorId||zone.edges.has(graph.connectors.get(a.connectorId)!.outgoing)));
}
describe("NH012 block-local ambient traffic",()=>{
  it("projects the active cross onto the four block corners and their road approaches",()=>{
    const zone=nh012BlockZone(graph,start);
    expect(zone.edges.size).toBe(24);
    expect(zone.entries).toHaveLength(8);
    expect(zone.exits.size).toBe(8);
    expect(nh012BlockZone(graph,{x:64.5,z:32},zone)).toBe(zone);
    expect(nh012BlockZone(graph,{x:68,z:32},zone).ix).toBe(zone.ix+1);
    const boundary=nh012BlockZone(graph,{x:-319,z:-319});
    expect(boundary.edges.size).toBe(16);
    expect(boundary.entries).toHaveLength(4);
  });
  it("starts with only the active block and keeps ordinary traffic on legal local lanes/turns",()=>{
    const sim=local(),zone=nh012BlockZone(graph,start);
    expect(sim.population).toBe(0);
    sim.updateBlockTraffic(start);
    expect(sim.population).toBe(NH012_BLOCK_CARS);
    const turns=new Set<string>();
    let differentIds=false;
    const initial=new Set(sim.agents.map(a=>a.id));
    for(let i=0;i<1200;i++){
      sim.updateBlockTraffic(start);sim.step();
      expect(sim.population).toBeLessThanOrEqual(NH012_BLOCK_CARS);
      expect(within(sim,zone)).toBe(true);
      expect(sim.validate()).toEqual([]);
      for(const a of sim.agents){
        if(!initial.has(a.id))differentIds=true;
        if(a.connectorId){
          const c=graph.connectors.get(a.connectorId)!;
          const e=graph.edges.get(c.incoming)!,n=graph.edges.get(c.outgoing)!;
          turns.add(e.dx*n.dx+e.dz*n.dz===1?"straight":"turn");
        }
      }
    }
    expect(turns).toEqual(new Set(["straight","turn"]));
    expect(differentIds).toBe(true);
    expect(sedanFleetAudit009(sim.snapshot()).vehicles).toBe(sim.population);
  });
  it("allocates each of the eight models exactly once in every full stable block",()=>{
    const sim=local(),repeat=local();
    sim.updateBlockTraffic(start);repeat.updateBlockTraffic(start);
    expect(sim.agents.map(a=>[a.id,a.modelId])).toEqual(repeat.agents.map(a=>[a.id,a.modelId]));
    expect(sim.agents).toHaveLength(NH012_BLOCK_CARS);
    expect(new Set(sim.agents.map(a=>a.modelId))).toEqual(new Set(FLEET_VEHICLES.map(v=>v.id)));
    const identities=new Map<string,string>();
    for(const a of sim.agents){
      const model=fleetVehicle(a.modelId)!;
      expect([a.length,a.width,a.paintId]).toEqual([model.length,model.width,fleetPaint(model,a.id)]);
    }
    for(const p of [start,next,{x:96,z:96}]){
      for(let i=0;i<240;i++){
        sim.updateBlockTraffic(p);sim.step();
        expect(sim.population).toBeLessThanOrEqual(NH012_BLOCK_TOTAL);
        for(const a of sim.agents){
          const identity=a.modelId+":"+a.paintId;
          if(identities.has(a.id))expect(identity).toBe(identities.get(a.id));
          identities.set(a.id,identity);
        }
      }
      // Wait for the existing retiring-agent deadlines and normal replenishment.
      for(let i=0;i<240&&sim.population!==NH012_BLOCK_CARS;i++){
        sim.updateBlockTraffic(p);sim.step();
      }
      expect(sim.population).toBe(NH012_BLOCK_CARS);
      expect(new Set(sim.agents.map(a=>a.modelId))).toEqual(new Set(FLEET_VEHICLES.map(v=>v.id)));
    }
  });
  it("retains overlapping traffic and removes old-zone agents within the handoff deadline",()=>{
    const sim=local();sim.updateBlockTraffic(start);
    const zone=nh012BlockZone(graph,next);
    const shared=sim.agents.filter(a=>zone.edges.has(a.edgeId)).map(a=>a.id);
    const previous=sim.agents.filter(a=>!zone.edges.has(a.edgeId)).map(a=>a.id);
    expect(shared.length).toBeGreaterThan(0);
    expect(previous.length).toBeGreaterThan(0);
    sim.updateBlockTraffic(next);
    expect(shared.every(id=>sim.agents.some(a=>a.id===id))).toBe(true);
    expect(previous.some(id=>sim.agents.some(a=>a.id===id))).toBe(true);
    run(sim,next,90);
    expect(previous.every(id=>!sim.agents.some(a=>a.id===id))).toBe(true);
    expect(within(sim,zone)).toBe(true);
    expect(sim.population).toBeLessThanOrEqual(NH012_BLOCK_CARS);
    expect(sim.validate()).toEqual([]);
  });
  it("bounds overlapping populations during repeated block changes and protects occupied cars",()=>{
    const sim=local();sim.updateBlockTraffic(start);
    const pin=sim.agents[0]!.id;
    for(const p of [{x:-288,z:-288},{x:288,z:288},{x:32,z:32},{x:160,z:-160}]){
      run(sim,p,10,pin);
      const zone=nh012BlockZone(graph,p);
      const retiring=sim.agents.filter(a=>a.id!==pin&&(!zone.edges.has(a.edgeId)||
        (a.connectorId&&!zone.edges.has(graph.connectors.get(a.connectorId)!.outgoing))));
      expect(retiring.length).toBeLessThanOrEqual(NH012_TRANSITION_CARS);
      expect(sim.agents.some(a=>a.id===pin)).toBe(true);
      expect(sim.validate()).toEqual([]);
    }
    run(sim,{x:160,z:-160},100,pin);
    expect(sim.agents.some(a=>a.id===pin)).toBe(true);
    run(sim,{x:160,z:-160},90);
    expect(sim.agents.some(a=>a.id===pin)).toBe(false);
    expect(sim.population).toBeLessThanOrEqual(NH012_BLOCK_CARS);
  });
  it("does not spawn an ambient car where the solid admission check rejects it",()=>{
    const sim=local();
    sim.configureSolidTraffic(()=>false);
    run(sim,start,25);
    expect(sim.population).toBe(0);
  });
});
