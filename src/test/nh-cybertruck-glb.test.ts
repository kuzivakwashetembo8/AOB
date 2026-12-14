import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {FLEET_VEHICLES,fleetPaint} from "@/game/vehicles/nh-fleet-vehicles";
import {stage6SteerStep} from "@/game/vehicles/nh-opt2-sedan-free-steering-stage6";

const staticModels=new Set(["defender","hilux","dodge","bmw"]);
describe("North Heights original source fidelity fleet",()=>{
 for(const model of FLEET_VEHICLES)it("validates "+model.name+" exact supplied bytes, source hierarchy and fit",()=>{
  const bytes=readFileSync("public"+model.asset);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(model.sha256);
  expect(bytes.length).toBe(model.bytes);
  expect(bytes.length).toBe(model.sourceBytes);
  expect(bytes.subarray(0,4).toString()).toBe("glTF");
  expect(bytes.readUInt32LE(4)).toBe(2);expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  expect(j.meshes.length).toBe(model.sourceMeshes);
  expect(j.meshes.reduce((a:number,m:{primitives:unknown[]})=>a+m.primitives.length,0)).toBe(model.sourcePrimitives);
  const triangles=j.meshes.reduce((a:number,m:{primitives:{indices?:number}[]})=>
   a+m.primitives.reduce((sum,p)=>sum+(p.indices===undefined?0:j.accessors[p.indices].count/3),0),0);
  expect(triangles).toBe(model.triangles);
  expect(j.images.every((im:{bufferView?:number;uri?:string})=>typeof im.bufferView==="number"&&!im.uri)).toBe(true);
  expect(model.sourceScale).toBeGreaterThan(0);
  expect(model.sourceOffset).toHaveLength(3);
  expect([model.sourceYaw,...model.sourceOffset].every(Number.isFinite)).toBe(true);
  expect(model.sourceWheelNodes).toHaveLength(staticModels.has(model.id)?0:4);
  expect(model.wheelCenters).toHaveLength(model.sourceWheelNodes.length);
  for(const [i,name] of model.sourceWheelNodes.entries()){
   expect(j.nodes.filter((node:{name:string})=>node.name===name)).toHaveLength(1);
   const c=model.wheelCenters[i]!;
   expect(Math.sign(c[2]!)).toBe(i<2?1:-1);
   // Babylon's left-handed source import mirrors glTF's X.
   expect(Math.sign(c[0]!)).toBe(i%2===0?-1:1);
   expect(c[1]).toBeCloseTo(model.radii[i]!,1);
  }
  if(model.wheelCenters.length){
   const c=model.wheelCenters;
   expect((c[0]![2]!+c[1]![2]!-c[2]![2]!-c[3]![2]!)/2).toBeCloseTo(model.wheelbase,2);
   expect(c[1]![0]!-c[0]![0]!).toBeCloseTo(model.track,2);
  }
  for(const name of model.paintMaterials){
   const paint=j.materials.find((m:{name:string})=>m.name===name);
   expect(paint).toBeDefined();
   expect(paint.pbrMetallicRoughness.baseColorTexture).toBeUndefined();
  }
  if(model.id==="cybertruck"){
   const steel=j.materials.find((m:{name:string})=>m.name==="Stainless_Steel_Brushed");
   expect(steel.pbrMetallicRoughness.baseColorTexture).toBeDefined();
   expect(steel.pbrMetallicRoughness.metallicRoughnessTexture).toBeDefined();
   expect(steel.normalTexture).toBeDefined();
  }else expect(j.extensionsUsed).toContain("KHR_draco_mesh_compression");
  expect(model.paints[0]).toBe("source");
  if(!model.paintMaterials.length)expect(model.paints).toEqual(["source"]);
  const colors=new Set(Array.from({length:40},(_,i)=>fleetPaint(model,"NH012:BLOCK:"+i)));
  expect(colors.size).toBe(model.paints.length);
 });
 it("uses each model's measured wheelbase in the same free-steering integrator",()=>{
  const short=stage6SteerStep(.8,.8,5,.05,2.66);
  const long=stage6SteerStep(.8,.8,5,.05,3.64);
  expect(short.yawDelta).toBeGreaterThan(long.yawDelta);
  expect(short.angle).toBe(long.angle);
 });
});
