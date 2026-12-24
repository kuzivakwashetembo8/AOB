import {describe,expect,it} from "vitest";
import {existsSync,readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {FLEET_VEHICLES} from "../game/vehicles/nh-fleet-vehicles";
const root="public/GLBs/PerformanceFleet";
const sha=(file:string)=>createHash("sha256").update(readFileSync(file)).digest("hex");
// Vercel runs prebuild before Vitest. Fresh developer checkouts without
// generated artifacts still run the exact-source/runtime unit suite.
describe.skipIf(!existsSync(root+"/manifest.json"))("PERF-004 generated mobile fleet",()=>{
 it("verifies all eight original and derived hashes and aggregate geometry budget",()=>{
  const manifest=JSON.parse(readFileSync(root+"/manifest.json","utf8"));
  expect(manifest.schema).toBe("nh-mobile-fleet-v1");
  expect(manifest.models.map((row:{id:string})=>row.id)).toEqual(FLEET_VEHICLES.map(m=>m.id));
  let original=0,budget=0,glass=0;
  for(const m of FLEET_VEHICLES){
   const row=manifest.models.find((r:{id:string})=>r.id===m.id);
   expect(row.sourceHash).toBe(m.sha256);
   expect(sha("public"+m.asset)).toBe(m.sha256);
   expect(sha(root+"/"+m.id+".glb")).toBe(row.outputHash);
   expect(row.triangles).toBeGreaterThan(0);expect(row.triangles).toBeLessThanOrEqual(row.sourceTriangles);
   original+=row.sourceTriangles;budget+=row.triangles;glass+=row.glass;
  }
  expect(budget).toBeLessThan(original*.5);
  expect(glass).toBe(6);
 });
});
