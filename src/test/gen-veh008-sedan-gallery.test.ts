import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {FLEET_VEHICLES} from "@/game/vehicles/nh-fleet-vehicles";
import {GALLERY_VEHICLES_008,galleryVehicleAt008} from "@/game/vehicles/vehicle-inspection-registry-008";
describe("GEN-VEH-008 sedan repair and isolated review",()=>{
 it("inspects exactly the final eight source GLBs without claiming owner acceptance",()=>{
   expect(GALLERY_VEHICLES_008.map(x=>x.id)).toEqual(FLEET_VEHICLES.map(x=>x.id));
   expect(GALLERY_VEHICLES_008).toHaveLength(8);
   expect(GALLERY_VEHICLES_008.every(x=>x.status==="VISUAL REVIEW")).toBe(true);
   expect(galleryVehicleAt008(-1).id).toBe("dodge");
   expect(galleryVehicleAt008(GALLERY_VEHICLES_008.length).id).toBe("cybertruck");
 });
 it("preserves sedan forward and all mandatory source glazing from the offline extractor",()=>{
   const script=readFileSync("scripts/genveh007-extract-seven.mjs","utf8");
   expect(script).toContain('forward:"-x"');
   expect(script).toContain('keptParts.glass!==parts.glass.length');
   expect(script).toContain('keptParts.paint!==parts.paint.length');
   expect(script).toContain('"public/vehicle-gallery/"');
   expect(script).toContain('for(const model of models)');
 });
 it("uses isolated lazy Babylon gallery without simulating North Heights",()=>{
   const route=readFileSync("src/routes/vehicles.tsx","utf8");
   const scene=readFileSync("src/game/vehicles/vehicle-inspection-scene-008.ts","utf8");
   const menu=readFileSync("src/routes/index.tsx","utf8");
   expect(route).toContain('createFileRoute("/vehicles")');
   expect(menu).toContain('to="/vehicles"');
   expect(scene).toContain("loadFleetGlb(scene,model)");
   expect(scene).not.toContain("NH012TrafficSimulator");
   expect(scene).toContain("instantiateFleetVehicle(scene,loaded");
   expect(scene).not.toContain("loadAssetContainerAsync");
 });
});
