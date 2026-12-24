import {describe,it,expect} from "vitest";
import {stage6SolidBuildingCheck,stage6RectanglesOverlap,STAGE6_WORLD_EDGE,type SedanStage6Blocker,type SedanStage6Pose} from "@/game/vehicles/nh-opt2-sedan-free-steering-stage6";

describe("conservative static building broad phase",()=>{
 it("matches the prior exhaustive collision predicate across grid boundaries, rotations and car sizes",()=>{
  let seed=1142;const random=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/2**32;
  const blockers:SedanStage6Blocker[]=Array.from({length:180},()=>({x:random()*620-310,z:random()*620-310,halfX:3+random()*20,halfZ:3+random()*18,yaw:random()*Math.PI}));
  const indexed=stage6SolidBuildingCheck(blockers);
  const exhaustive=(pose:SedanStage6Pose,length:number,width:number)=>{
   const extent=Math.hypot(length/2,width/2);
   if(Math.abs(pose.x)>STAGE6_WORLD_EDGE-extent||Math.abs(pose.z)>STAGE6_WORLD_EDGE-extent)return false;
   return !blockers.some(b=>Math.hypot(pose.x-b.x,pose.z-b.z)<=extent+Math.hypot(b.halfX,b.halfZ)&&stage6RectanglesOverlap({x:pose.x,z:pose.z,hw:width/2,hl:length/2,heading:pose.heading},{x:b.x,z:b.z,hw:b.halfX,hl:b.halfZ,heading:b.yaw}));
  };
  for(let i=0;i<12000;i++){
   const pose={x:random()*680-340,z:random()*680-340,heading:random()*Math.PI*2},length=3.5+random()*3,width=1.5+random()*1.2;
   expect(indexed(pose,length,width)).toBe(exhaustive(pose,length,width));
  }
 });
});
