/**
 * NH-REBUILD-005: Actual Rapier terrain/street/sidewalk + building collision.
 * Separate from South Ward's runtime; uses its accepted MeridianPhysics
 * controller and kinematic capsule, not Babylon mesh collision flags.
 */
import RAPIER from "@dimforge/rapier3d-compat";
import { Mesh, Scene, VertexBuffer } from "@babylonjs/core";
import { MeridianPhysics } from "@/game/physics/rapier-world";
import type { BuildingSpec } from "@/game/world-generation/schema";
import { northHeightsGround } from "./north-heights-reconstruction-001";
import {finchFloorRing004} from "./north-heights-finch-elevator-structure-004";
import {northHeightsBuildingShaft019} from "./north-heights-building-lift-plan-019";
import {NorthHeightsFloorResidency,upperFloorBoxes,type UpperFloorPlan,type UpperFloorBox} from "./north-heights-collision-residency";

export type NHStaticCollisionCounts005={exterior:number;ground:number;shaft:number;upper_floor:number;roof:number};
export interface NorthHeightsWalk005 {
  readonly floorResidency?:NorthHeightsFloorResidency;
  readonly upperFloorPlan?:Readonly<{groups:number;colliders:number}>;
  readonly staticCollisionCounts?:Readonly<NHStaticCollisionCounts005>;
  readonly physics: MeridianPhysics;
  readonly buildingCount: number;
  readonly surfaceCount: number;
  step(input:{x:number;z:number;speed:number;dt:number;jump:boolean}):{
    position:{x:number;y:number;z:number};
    grounded:boolean;
    speed:number;
    verticalVelocity:number;
  };
  transfer(position:{x:number;y:number;z:number}):boolean;
  reset(x:number,z:number):void;
  dispose():void;
}
export function northHeightsBuildingCollision005(lots:readonly BuildingSpec[]){
  return lots.map(lot=>{
    const w=lot.overrides?.width??12;
    const d=lot.overrides?.depth??12;
    const floors=lot.overrides?.floors??4;
    const floorHeight=lot.overrides?.floorHeight??3.1;
    const height=Math.max(2,floors*floorHeight);
    const x=lot.position.x,z=lot.position.z,y=northHeightsGround(x,z);
    return {id:lot.id,
      position:{x,y:y+height/2+.8,z},
      halfExtents:{x:Math.max(1,w/2),y:height/2,z:Math.max(1,d/2)},
      yaw:lot.yawRadians??0,
    };
  });
}

/** Same shape, center, rotation, thickness and ring cutout as the original
 * all-floor loop. Floor 2 corresponds to its original f=1. */
export function northHeightsUpperFloorPlan005(lot:BuildingSpec):UpperFloorPlan{
 const w=lot.overrides?.width??12,d=lot.overrides?.depth??12;
 const floors=lot.overrides?.floors??4,fh=lot.overrides?.floorHeight??3.1;
 const x=lot.position.x,z=lot.position.z,yaw=lot.yawRadians??0;
 const shaft=northHeightsBuildingShaft019(lot);
 const sections=floors>1?(shaft?finchFloorRing004(x,z,w-.6,d-.6,shaft):[{x,z,width:w-.6,depth:d-.6}]):[];
 return {id:lot.id,baseY:northHeightsGround(x,z)+.8,floorHeight:fh,floors:Math.ceil(floors),
  parts:sections.filter(p=>p.width>0&&p.depth>0).map(p=>({x:p.x,z:p.z,halfX:p.width/2,halfZ:p.depth/2,yaw}))};
}

/** A single Rapier trimesh per independently owned visible ground layer. */
export async function createNorthHeightsWalk005(
  scene:Scene,lots:readonly BuildingSpec[],spawn:{x:number;z:number},
  options?:{residentUpperFloors?:boolean;onResidencyError?:(error:unknown)=>void},
):Promise<NorthHeightsWalk005>{
  const physics=await MeridianPhysics.create();
  const handles:{dispose:()=>void}[]=[];
  let surfaceCount=0,buildingCount=0;
  const staticCollisionCounts:NHStaticCollisionCounts005={exterior:0,ground:0,shaft:0,upper_floor:0,roof:0};
  const floorPlans:UpperFloorPlan[]=[];
  const upperFloorPlan={groups:0,colliders:0};
  let floorResidency:NorthHeightsFloorResidency|undefined;
  const addUpper=(box:UpperFloorBox)=>{
   const handle=physics.addStaticBox(box.position,box.halfExtents,box.yaw);
   staticCollisionCounts.upper_floor++;
   let removed=false;
   return {dispose(){if(removed)return;handle.dispose();removed=true;staticCollisionCounts.upper_floor--;}};
  };
  let verticalVelocity=0, grounded=false, jumpHeld=false, disposed=false;
  const addSurface=(name:string)=>{
    const mesh=scene.getMeshByName(name);
    if(!(mesh instanceof Mesh))throw Error("NH-005 physical surface missing: "+name);
    // These generated meshes are already in world coordinates with unit
    // transforms. Collision exactly matches the triangles visible on screen.
    const coords=mesh.getVerticesData(VertexBuffer.PositionKind);
    const inds=mesh.getIndices();
    if(!coords?.length||!inds?.length)throw Error("NH-005 surface empty: "+name);
    const vertices=new Float32Array(coords);
    const triangles=new Uint32Array(inds);
    const body=physics.world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    try {
      physics.world.createCollider(RAPIER.ColliderDesc.trimesh(vertices,triangles),body);
    } catch(error){physics.world.removeRigidBody(body);throw error;}
    handles.push({dispose:()=>physics.world.removeRigidBody(body)});
    surfaceCount++;
  };
  try {
    addSurface("nh-ridge-terrain");
    addSurface("nh003-road:asphalt");
    addSurface("nh003-road:pavement");
    // New park lawns and building-lot concrete become real walkable surfaces.
    // Legacy NH-005 isolated tests omit them; they are optional at that level.
    for(const block of ["nh008-block:grass","nh008-block:concrete"]){
      if(scene.getMeshByName(block))addSurface(block);
    }
    // Painted crossings have no independent collision surface. Curbs are
    // <=0.205m and covered by the existing Rapier 0.28m autostep.
    // NH-010: the original one-solid-box collider blocked the door AND every
    // room. Use physical wall segments with a +Z opening plus pure-white
    // supporting floor slabs. Keep complete building footprints vehicle-only.
    for(const lot of lots){
      const w=lot.overrides?.width??12,d=lot.overrides?.depth??12;
      const floors=lot.overrides?.floors??4,fh=lot.overrides?.floorHeight??3.1;
      const h=Math.max(2,floors*fh);
      const x=lot.position.x,z=lot.position.z,y=northHeightsGround(x,z)+.8;
      // Visual facades start 0.8m above terrain, but the walkable ground
      // floor is only 0.27m above terrain. Extend the closed physical shell
      // down so a person cannot walk beneath the window glazing.
      const shellBase=y-.62,shellH=h+.62;
      const t=.22;
      const wall=(px:number,py:number,pz:number,hw:number,hh:number,hd:number,category:keyof NHStaticCollisionCounts005="exterior")=>{
        if(hw<=0||hh<=0||hd<=0)return;
        handles.push(physics.addStaticBox({x:px,y:py,z:pz},
          {x:hw,y:hh,z:hd},lot.yawRadians??0));
        staticCollisionCounts[category]++;
      };
      // Four continuous walls. The +Z facade is physically closed to match
      // the uninterrupted window glazing; no pedestrian opening is retained.
      wall(x,shellBase+shellH/2,z-d/2,w/2,shellH/2,t/2);
      wall(x-w/2,shellBase+shellH/2,z,t/2,shellH/2,d/2);
      wall(x+w/2,shellBase+shellH/2,z,t/2,shellH/2,d/2);
      wall(x,shellBase+shellH/2,z+d/2,w/2,shellH/2,t/2);
      // The 0.27m-high white floor can be reached via Rapier 0.28m step.
      wall(x,y-.58,z,(w-.6)/2,.05,(d-.6)/2,"ground");
      const shaft=northHeightsBuildingShaft019(lot);
      if(shaft&&!shaft.finch){
       const h=shaft.topFloorOffset-shaft.bottomFloorOffset+fh-.12;
       const cy=northHeightsGround(x,z)+shaft.bottomFloorOffset+h/2;
       // Side/back Rapier walls match the visible glass enclosure.
       wall(shaft.x-shaft.halfX,cy,shaft.z,.055,h/2,shaft.halfZ,"shaft");
       wall(shaft.x+shaft.halfX,cy,shaft.z,.055,h/2,shaft.halfZ,"shaft");
       wall(shaft.x,cy,shaft.z-shaft.halfZ,shaft.halfX,h/2,.055,"shaft");
      }
      const plan=northHeightsUpperFloorPlan005(lot);
      if(plan.parts.length&&plan.floors>1){
        const groups=plan.floors-1;
        upperFloorPlan.groups+=groups;upperFloorPlan.colliders+=groups*plan.parts.length;
        if(options?.residentUpperFloors)floorPlans.push(plan);
        else for(let floor=2;floor<=plan.floors;floor++)
          for(const box of upperFloorBoxes(plan,floor))handles.push(addUpper(box));
      }
      wall(x,y+h-.12,z,(w-.6)/2,.12,(d-.6)/2,"roof");
      // A planar envelope stops cars taking the pedestrian passage without
      // making any artificial invisible collider for Voight.
      handles.push(physics.addVehiclePlanarBarrier({
        x,z,halfX:w/2+.25,halfZ:d/2+.25,yaw:lot.yawRadians??0,
      }));
      buildingCount++;
    }
    if(options?.residentUpperFloors){
      floorResidency=new NorthHeightsFloorResidency(floorPlans,addUpper,
       ()=>physics.commitStaticCollisionTopology(),
       error=>{console.error("[NH-P1] Upper-floor collision activation failed",error);options.onResidencyError?.(error);});
    }
    const reset=(x:number,z:number)=>{
      // The shared capsule uses a centre 0.92 m above foot position.
      const position={x,y:northHeightsGround(x,z)+.075+.92+.18,z};
      if(floorResidency&&!floorResidency.prepare(position))return;
      verticalVelocity=0;grounded=false;jumpHeld=false;
      physics.setPlayerPosition(position);
    };
    // Fail the initial load rather than allow an unprepared spawn.
    const initial={x:spawn.x,y:northHeightsGround(spawn.x,spawn.z)+.075+.92+.18,z:spawn.z};
    if(floorResidency&&!floorResidency.prepare(initial))throw Error("NH-P1 initial collision preparation failed");
    reset(spawn.x,spawn.z);
    return {
      physics,buildingCount,surfaceCount,staticCollisionCounts,upperFloorPlan,...(floorResidency?{floorResidency}:{}),
      reset,
      transfer(position){
        if(floorResidency&&!floorResidency.prepare(position))return false;
        verticalVelocity=0;grounded=false;jumpHeld=false;
        physics.setPlayerPosition(position);
        return true;
      },
      step(input){
        if(disposed)throw Error("NH-005: physics stepped after disposal");
        const dt=Math.min(1/30,Math.max(0,input.dt));
        const planar=Math.hypot(input.x,input.z);
        const speed=input.speed;
        const factor=planar>1?1/planar:1;
        if(input.jump && !jumpHeld && grounded){
          verticalVelocity=5.2;
          grounded=false;
        }
        jumpHeld=input.jump;
        verticalVelocity=Math.max(-30,verticalVelocity-9.81*dt);
        const desired={x:input.x*factor*speed*dt,y:verticalVelocity*dt,z:input.z*factor*speed*dt};
        if(floorResidency){
          const at=physics.playerPosition(),next={x:at.x+desired.x,y:at.y+desired.y,z:at.z+desired.z};
          if(!floorResidency.prepare(at,next))
            return {position:at,grounded,speed:0,verticalVelocity:0};
        }
        const result=physics.movePlayer(desired);
        grounded=result.grounded;
        if(grounded&&verticalVelocity<0)verticalVelocity=0;
        const actual=Math.hypot(result.movement.x,result.movement.z)/Math.max(.001,dt);
        return {position:physics.playerPosition(),grounded,speed:actual,verticalVelocity};
      },
      dispose(){
        if(disposed)return;
        disposed=true;
        floorResidency?.dispose();
        for(const handle of handles.reverse())handle.dispose();
        physics.destroy();
      },
    };
  } catch(error){
    floorResidency?.dispose();
    for(const handle of handles.reverse())handle.dispose();
    physics.destroy();
    throw error;
  }
}
