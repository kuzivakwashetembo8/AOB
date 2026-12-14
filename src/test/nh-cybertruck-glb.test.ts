import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {FLEET_VEHICLES,fleetPaint} from "@/game/vehicles/nh-fleet-vehicles";
import {stage6SteerStep} from "@/game/vehicles/nh-opt2-sedan-free-steering-stage6";

const wheelNames=["Front_Left_Wheel","Front_Right_Wheel","Back_Left_Wheel","Back_Right_Wheel"];
describe("Final North Heights source GLB fleet",()=>{
 for(const model of FLEET_VEHICLES)it("validates "+model.name+" bytes, orientation, hub spacing and materials",()=>{
  const bytes=readFileSync("public"+model.asset);
  expect(createHash("sha256").update(bytes).digest("hex")).toBe(model.sha256);
  expect(bytes.length).toBe(model.bytes);
  expect(bytes.length).toBeLessThan(model.sourceBytes);
  expect(bytes.subarray(0,4).toString()).toBe("glTF");
  expect(bytes.readUInt32LE(4)).toBe(2);expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const j=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  expect(j.extensionsUsed).toContain("KHR_mesh_quantization");
  expect(j.images.every((im:{bufferView?:number;uri?:string})=>typeof im.bufferView==="number"&&!im.uri)).toBe(true);
  const wheels=wheelNames.map(name=>j.nodes.find((node:{name:string})=>node.name===name));
  for(const [i,wheel] of wheels.entries()){
   expect(wheel.children.length).toBeGreaterThan(0);
   expect(wheel.translation.length).toBe(3);
   expect(Math.sign(wheel.translation[2])).toBe(i<2?1:-1);
   expect(Math.sign(wheel.translation[0])).toBe(i%2===0?1:-1);
   expect(wheel.translation[1]).toBeCloseTo(model.radii[i]!,1);
  }
  const z=(i:number)=>wheels[i].translation[2];
  expect(((z(0)+z(1))-(z(2)+z(3)))/2).toBeCloseTo(model.wheelbase,2);
  expect(wheels[0].translation[0]-wheels[1].translation[0]).toBeCloseTo(model.track,2);
  const paints=j.materials.filter((m:{name:string})=>m.name.startsWith("Fleet_Paint_"));
  if(model.id==="cybertruck"){
   expect(paints.length).toBe(0);
   const steel=j.materials.find((m:{name:string})=>m.name==="Stainless_Steel_Brushed");
   expect(steel.pbrMetallicRoughness.baseColorTexture).toBeDefined();
   expect(steel.pbrMetallicRoughness.metallicRoughnessTexture).toBeDefined();
   expect(steel.normalTexture).toBeDefined();
  }else expect(paints.length).toBeGreaterThan(0);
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
