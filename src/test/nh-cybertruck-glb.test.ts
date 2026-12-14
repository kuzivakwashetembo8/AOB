import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";

describe("North Heights approved Cybertruck GLB",()=>{
 it("retains the exact approved model, four separately addressable pivots and embedded PBR textures",()=>{
  const bytes=readFileSync("public/GLBs/Cars/AOB_Cybertruck.glb");
  expect(createHash("sha256").update(bytes).digest("hex"))
    .toBe("503c21ff8323e45e8ff1c43b65b587c181781945f15b821f8f0bc954db956f1e");
  expect(bytes.subarray(0,4).toString()).toBe("glTF");
  expect(bytes.readUInt32LE(4)).toBe(2);
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
  const names=json.nodes.map((node:{name:string})=>node.name);
  expect(new Set(names).size).toBe(names.length);
  for(const name of ["Front_Left_Wheel","Front_Right_Wheel","Back_Left_Wheel","Back_Right_Wheel"]){
   const wheel=json.nodes.find((node:{name:string})=>node.name===name);
   expect(wheel?.children.length).toBeGreaterThan(0);
   expect(wheel?.translation.length).toBe(3);
   expect(Math.sign(wheel.translation[2])).toBe(name.startsWith("Front")?1:-1);
  }
  expect(json.images).toHaveLength(3);
  const steel=json.materials.find((material:{name:string})=>material.name==="Stainless_Steel_Brushed");
  expect(steel.pbrMetallicRoughness.baseColorTexture).toBeDefined();
  expect(steel.pbrMetallicRoughness.metallicRoughnessTexture).toBeDefined();
  expect(steel.normalTexture).toBeDefined();
 });
});
