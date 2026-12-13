import {describe,it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {normalizeThirdPersonCameraDistance,CAMERA_DISTANCE_DEFAULT} from "../ui/menus/settings-state";
import {resolveNorthHeightsThirdPersonCamera,clampNorthHeightsPitch,clampNorthHeightsActorXZ,constrainNorthHeightsRearCameraXZ} from "../game/camera/third-person-camera-constraints";
import {NORTH_HEIGHTS_COORDS,NORTH_HEIGHTS_X_STREETS,NORTH_HEIGHTS_Z_STREETS,northHeightsLocationAt,northHeightsAreaAt} from "../game/world-generation/north-heights-location-009";
import {MERCER_EXTRA_GLB_SPECS} from "../game/vehicles/mercer-additional-parked-glbs-006";
const source=(p:string)=>readFileSync(resolve(process.cwd(),p),"utf8");
describe("NH-009 approval / pure geometry and integration contracts",()=>{
  it("preserves the exactly accepted main reflection code, not GLASS-001/002",()=>{
    const world=source("src/game/experiments/north-heights-reconstruction-001.ts");
    const rejected=["MeridianGlassSystem","glass-day-v2.svg","selectMeridianGlassVariant"];
    for(const marker of rejected)expect(world).not.toContain(marker);
    expect(world).toContain("function createGlassReflection005(scene:Scene):DynamicTexture");
    expect(world).toContain("width:256,height:128");
    expect(world).toContain("mat.alpha = 0.74");
    expect(world).toContain("tex.level=.24");
    expect(world).toContain("fresnel.bias=.08;fresnel.power=2.7");
    expect(world).toContain('material.reflectionTexture=environment');
  });
  it("global camera preference normalizes invalid and legacy values",()=>{
    expect(CAMERA_DISTANCE_DEFAULT).toBe(4.5);
    expect(normalizeThirdPersonCameraDistance(undefined)).toBe(4.5);
    expect(normalizeThirdPersonCameraDistance(Number.NaN)).toBe(4.5);
    expect(normalizeThirdPersonCameraDistance(-5)).toBe(3);
    expect(normalizeThirdPersonCameraDistance(20)).toBe(8);
    expect(normalizeThirdPersonCameraDistance(3.75)).toBe(3.75);
    const editor=source("src/ui/menus/settings-editor.tsx");
    const session=source("src/ui/game-session.tsx");
    expect(editor).toContain('"Camera Distance", 8, 3, " m", .25');
    expect(session).toContain("distanceMeters: settings.thirdPersonCameraDistanceMeters");
  });
  it("never puts camera below actual graded ground or outside city when walking/flying",()=>{
    const terrain=(x:number,z:number)=>4+42*Math.max(0,(z+120)/440)**2+0.02*x;
    for(const yaw of [0,.4,1.6,3.8,5.5])for(const pitch of [-99,-1,0,1,99]){
      const actor={x:27,y:terrain(27,135)+1.12,z:135};
      const camera=resolveNorthHeightsThirdPersonCamera(actor,yaw,pitch,4.5,terrain);
      expect(camera.position.y).toBeGreaterThanOrEqual(terrain(camera.position.x,camera.position.z)+.849);
      expect(camera.position.x).toBeGreaterThanOrEqual(-309);
      expect(camera.position.x).toBeLessThanOrEqual(309);
      expect(camera.position.z).toBeGreaterThanOrEqual(-309);
      expect(camera.position.z).toBeLessThanOrEqual(309);
      expect(Number.isFinite(camera.position.y)).toBe(true);
    }
    expect(clampNorthHeightsPitch(2)).toBe(1.55);
    expect(clampNorthHeightsPitch(-2)).toBe(-1.15);
    expect(clampNorthHeightsActorXZ(800,-900)).toEqual({x:309,z:-309});
    const blocking=resolveNorthHeightsThirdPersonCamera({x:0,y:2,z:0},0,0,8,()=>0,[
      {x:0,y:2,z:-4,halfX:3,halfY:3,halfZ:1},
    ]);
    expect(blocking.radius).toBeLessThan(8);
  });
  it("keeps the on-foot camera on the rear ray at world edges, all yaw angles and pitch limits",()=>{
    const terrain=()=>0;
    const positions=[{x:0,y:2,z:0},{x:308.8,y:2,z:308},{x:-308,y:2,z:308.9},
      {x:-309,y:2,z:-309},{x:309,y:2,z:-308.8}];
    for(const actor of positions)for(let yaw=0;yaw<2*Math.PI;yaw+=Math.PI/12)
      for(const pitch of [-1.15,0,1.55]){
        const {position}=resolveNorthHeightsThirdPersonCamera(actor,yaw,pitch,4.5,terrain,[],true);
        const dx=position.x-actor.x,dz=position.z-actor.z;
        expect(dx*Math.cos(yaw)-dz*Math.sin(yaw)).toBeCloseTo(0,8);
        expect(dx*Math.sin(yaw)+dz*Math.cos(yaw)).toBeLessThanOrEqual(1e-8);
        expect(Math.abs(position.x)).toBeLessThanOrEqual(309+1e-8);
        expect(Math.abs(position.z)).toBeLessThanOrEqual(309+1e-8);
        expect(position.y).toBeGreaterThanOrEqual(.85);
      }
  });
  it("shortens the rear ray after an interior clamp without changing vertical clearance",()=>{
    const actor={x:0,y:2,z:0};
    const position=constrainNorthHeightsRearCameraXZ(actor,{x:-.4,y:2.4,z:-1.2},Math.PI/4);
    expect(position.x).toBeCloseTo(-.4);
    expect(position.z).toBeCloseTo(-.4);
    expect(position.y).toBe(2.4);
    const blocker={x:0,y:2,z:-4,halfX:3,halfY:3,halfZ:1};
    const rear=resolveNorthHeightsThirdPersonCamera(actor,0,0,8,()=>0,[blocker],true);
    const unobstructed=resolveNorthHeightsThirdPersonCamera(actor,0,0,8,()=>0,[],true);
    expect(rear.position.z).toBeGreaterThan(unobstructed.position.z);
    expect(rear.position.z).toBeLessThan(0);
    expect(rear.position.x).toBeCloseTo(0);
    // The existing passenger camera still uses independent world-axis clamps.
    const edge={x:308.9,y:2,z:308};
    const passenger=resolveNorthHeightsThirdPersonCamera(edge,5*Math.PI/4,0,4.5,()=>0);
    expect(passenger.position.x).toBe(309);
    expect(passenger.position.z).toBe(309);
    const locked=resolveNorthHeightsThirdPersonCamera(edge,5*Math.PI/4,0,4.5,()=>0,[],true);
    expect(locked.position.x).toBeCloseTo(309);
    expect(locked.position.z).toBeCloseTo(308.1);
  });
  it("uses camera yaw for both character models even at rest and keeps movement camera-relative",()=>{
    const city=source("src/game/experiments/north-heights-city-8.ts");
    expect(city).toContain('const lockRearView=mode==="walk"&&!ridingSedanId&&!machineView');
    expect(city).toContain("actor.anchor.rotation.y=headingYaw");
    expect(city).toContain("humanoid.root.rotation.y=headingYaw");
    expect(city).toContain("const forward=heading.scale(z).add(side.scale(x))");
    expect(city).toContain("actor.updateControlled(last,headingYaw");
    expect(city).not.toContain("headingYaw=Math.atan2(forward.x,forward.z)");
    expect(city).toContain("if(lockRearView)p=constrainNorthHeightsRearCameraXZ(player,p,yaw)");
  });
  it("covers all 22 unique named axes and all 100 named blocks",()=>{
    expect(NORTH_HEIGHTS_COORDS).toHaveLength(11);
    expect(new Set([...NORTH_HEIGHTS_X_STREETS,...NORTH_HEIGHTS_Z_STREETS]).size).toBe(22);
    const areas=new Set<string>(),blocks=new Set<string>();
    for(let row=1;row<=10;row++)for(let col=1;col<=10;col++){
      const pos={x:-320+(col-.5)*64,z:-320+(row-.5)*64};
      const loc=northHeightsLocationAt(pos);
      expect(loc.blockId).toBe("NH-"+String(row).padStart(2,"0")+"-"+String(col).padStart(2,"0"));
      expect(loc.area).toBe(northHeightsAreaAt(row,col));
      areas.add(loc.area);blocks.add(loc.blockId);
    }
    expect(areas.size).toBe(6);
    expect(blocks.size).toBe(100);
    for(let i=0;i<11;i++){
      const x=northHeightsLocationAt({x:NORTH_HEIGHTS_COORDS[i]!,z:-99});
      const z=northHeightsLocationAt({x:-99,z:NORTH_HEIGHTS_COORDS[i]!});
      expect(x.streetId).toBe("nh-road-x-"+i);
      expect(z.streetId).toBe("nh-road-z-"+i);
    }
  });
  it("preserves the parking parcel but does NOT load the six parked GLBs in North Heights",()=>{
    // Source assets remain present for other districts, but no runtime fetch
    // is authorized for these six objects in the Stage 6 North Heights world.
    expect(MERCER_EXTRA_GLB_SPECS).toHaveLength(6);
    const city=source("src/game/experiments/north-heights-city-8.ts");
    expect(city).not.toContain("createMercerExtraParkedGLBs");
    expect(city).not.toContain("MERCER_EXTRA_GLB_SPECS");
    expect(city).not.toContain("validateNorthHeightsParking010");
    expect(city).not.toContain("maxConcurrent:mobile?2:3");
    expect(city).toContain("0 parked GLB vehicle loads");
    // The previously accepted vacant parking parcels stay valid geometry.
    const renderer=source("src/game/experiments/north-heights-reconstruction-001.ts");
    expect(renderer).toContain("NORTH_HEIGHTS_RESERVED_PARKING_BLOCKS_010");
    expect(renderer).toContain(".filter(tree=>!NORTH_HEIGHTS_PARKING_LOTS_010.some");
    expect(renderer).toContain("Math.abs(tree.x-lot.x)<=lot.width/2+1.5");
    const spatial=source("src/game/experiments/north-heights-spatial-plan-010.ts");
    expect(spatial).toContain('blockId:"NH-03-05"');
    expect(spatial).toContain('blockId:"NH-04-07"');

  });
});
