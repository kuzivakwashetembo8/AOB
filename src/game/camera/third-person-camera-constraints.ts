/** Shared third-person constraints, North Heights' graded terrain geometry. */
import {normalizeThirdPersonCameraDistance} from "@/ui/menus/settings-state";
export type CameraPoint={x:number;y:number;z:number};
export type CameraBox={x:number;y:number;z:number;halfX:number;halfY:number;halfZ:number};
export const NORTH_HEIGHTS_CAMERA_LIMIT=309;
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
export function clampNorthHeightsPitch(pitch:number){return clamp(Number.isFinite(pitch)?pitch:0,-1.15,1.55);}
export function clampNorthHeightsActorXZ(x:number,z:number){
  return {x:clamp(x,-NORTH_HEIGHTS_CAMERA_LIMIT,NORTH_HEIGHTS_CAMERA_LIMIT),
    z:clamp(z,-NORTH_HEIGHTS_CAMERA_LIMIT,NORTH_HEIGHTS_CAMERA_LIMIT)};
}
/** Keep a directional gesture independent of the camera's automatic follow rotation. */
export type NorthHeightsTravelInput={basisYaw:number;inputYaw:number};
export function resolveNorthHeightsTravelInput(
  x:number,z:number,headingYaw:number,previous:NorthHeightsTravelInput|null,
):NorthHeightsTravelInput|null{
  if(Math.hypot(x,z)<=.02)return null;
  const inputYaw=Math.atan2(x,z);
  // Returning the input to forward continues along the character's new heading,
  // even when the joystick never passed through its neutral position.
  const returningForward=previous&&Math.abs(inputYaw)<=Math.PI/12&&Math.abs(previous.inputYaw)>Math.PI/12;
  const basisYaw=returningForward?headingYaw-inputYaw:previous?.basisYaw??headingYaw;
  return {basisYaw,inputYaw};
}
/** Desktop digital directions are targets, not instantaneous character rotations. */
export function advanceNorthHeightsKeyboardHeading(headingYaw:number,targetYaw:number,dt:number){
  const delta=Math.atan2(Math.sin(targetYaw-headingYaw),Math.cos(targetYaw-headingYaw));
  const maxTurn=(2*Math.PI/3)*Math.max(0,dt);
  return headingYaw+clamp(delta,-maxTurn,maxTurn);
}
/** Frame-rate independent, shortest-arc rear-camera follow. */
export function followNorthHeightsCameraYaw(yaw:number,headingYaw:number,dt:number){
  const delta=Math.atan2(Math.sin(headingYaw-yaw),Math.cos(headingYaw-yaw));
  if(Math.abs(delta)<.001)return yaw+delta;
  return yaw+delta*(1-Math.exp(-18*Math.max(0,dt)));
}
/** Shorten the camera offset along its rear ray rather than allowing axis clamps to orbit it. */
export function constrainNorthHeightsRearCameraXZ(actor:CameraPoint,position:CameraPoint,yaw:number):CameraPoint{
  const rearX=-Math.sin(yaw),rearZ=-Math.cos(yaw);
  let distance=Infinity;
  if(Math.abs(rearX)>1e-8)distance=Math.min(distance,(position.x-actor.x)/rearX);
  if(Math.abs(rearZ)>1e-8)distance=Math.min(distance,(position.z-actor.z)/rearZ);
  distance=Math.max(0,distance);
  return {x:actor.x+rearX*distance,y:position.y,z:actor.z+rearZ*distance};
}
export function resolveNorthHeightsThirdPersonCamera(
  actor:CameraPoint,yaw:number,pitch:number,distanceMeters:number,
  terrain:(x:number,z:number)=>number,blockers:readonly CameraBox[]=[],rearAligned=false,shoulderRatio=0,
){
  const orbit=clampNorthHeightsPitch(pitch),distance=shoulderRatio?1.12:normalizeThirdPersonCameraDistance(distanceMeters);
  const target={x:actor.x,y:actor.y+.55,z:actor.z};
  const direction={x:-Math.sin(yaw)*Math.cos(orbit),y:.21-Math.sin(orbit),z:-Math.cos(yaw)*Math.cos(orbit)};
  if(shoulderRatio){
    // Same obstruction sweep as free orbit, including the lateral boom.
    direction.x-=Math.cos(yaw)*shoulderRatio;
    direction.z+=Math.sin(yaw)*shoulderRatio;
    direction.y=-Math.sin(orbit);
  }
  const origin={x:target.x,y:target.y+(shoulderRatio?0:.25),z:target.z};
  const far={x:origin.x+direction.x*distance,y:origin.y+direction.y*distance,z:origin.z+direction.z*distance};
  const segment={x:far.x-origin.x,y:far.y-origin.y,z:far.z-origin.z};
  let radius=distance;
  // Short-range analytic physical building blockers instead of Babylon picks
  // (North Heights' batched glass and walls are explicitly unpickable).
  for(const box of blockers){
    if(Math.abs(box.x-actor.x)>distance+box.halfX+1||Math.abs(box.z-actor.z)>distance+box.halfZ+1)continue;
    let entry=0,exit=1;
    for(const axis of ["x","y","z"] as const){
      const half=box[axis==="x"?"halfX":axis==="y"?"halfY":"halfZ"]+.15;
      const min=box[axis]-half,max=box[axis]+half;
      const o=origin[axis],v=segment[axis];
      if(Math.abs(v)<1e-8){if(o<min||o>max){exit=-1;break;}continue;}
      const first=(min-o)/v,second=(max-o)/v;
      entry=Math.max(entry,Math.min(first,second));
      exit=Math.min(exit,Math.max(first,second));
      if(entry>exit)break;
    }
    if(entry<=exit&&exit>=0&&entry<=1){
      radius=Math.min(radius,Math.max(shoulderRatio?.32:1.65,entry*distance-.3));
    }
  }
  // Actor and detached-camera limits do not apply to the follow boom.
  // The last street can lie beyond the free-camera boundary.
  const boom={
    x:origin.x+direction.x*radius,
    y:origin.y+direction.y*radius,
    z:origin.z+direction.z*radius,
  };
  const {x,z}=rearAligned?constrainNorthHeightsRearCameraXZ(actor,boom,yaw):boom;
  let y=boom.y;
  // Camera and every sightline sample remain above actual graded ground.
  for(let i=1;i<=8;i++){
    const t=i/8,px=target.x+(x-target.x)*t,pz=target.z+(z-target.z)*t;
    const required=terrain(px,pz)+.85,actual=target.y+(y-target.y)*t;
    if(Number.isFinite(required)&&actual<required)y+=Math.min(18,(required-actual)/t);
  }
  y=Math.max(y,terrain(x,z)+.85);
  return {position:{x,y,z},target,orbit,radius};
}

/** Skyward viewing is independent of the camera capsule's terrain clearance. */
export function northHeightsSkyLookTarget(camera:CameraPoint,actor:CameraPoint,yaw:number,pitch:number){
 const p=clampNorthHeightsPitch(pitch);
 const amount=clamp((p-.18)/.72,0,1);
 const forward={x:camera.x+Math.sin(yaw)*Math.cos(p)*35,
   y:camera.y+Math.sin(p)*35,z:camera.z+Math.cos(yaw)*Math.cos(p)*35};
 return {x:actor.x+(forward.x-actor.x)*amount,
  y:actor.y+.55+(forward.y-actor.y-.55)*amount,
  z:actor.z+(forward.z-actor.z)*amount};
}
