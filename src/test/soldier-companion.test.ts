import {describe,it,expect} from "vitest";
import {CompanionTrail} from "../game/character/companion-trail";
import {FootstepClock} from "../game/audio/character/footstep-clock";
import {readFileSync} from "node:fs";

describe("North Heights companion",()=>{
  it("follows turns and stops short of the leader",()=>{
    const trail=new CompanionTrail({x:0,y:1,z:0},0);
    for(let i=1;i<=160;i++){
      const target={x:Math.max(0,i-80)*.05,y:1,z:Math.min(i,80)*.05};
      trail.follow(target,1/60,1.6,()=>true);
      if(trail.position.x>.35)expect(trail.position.z).toBeGreaterThan(3.65);
    }
    for(let i=0;i<120;i++)trail.follow({x:4,y:1,z:4},1/60,1.6,()=>true);
    expect(trail.position.x).toBeCloseTo(2.4,0);
  });
  it("rejects blocked steps and clears the old route after switching",()=>{
    const trail=new CompanionTrail({x:0,y:1,z:0},0);
    const goal={x:0,y:1,z:8};
    for(let i=0;i<100;i++)trail.follow(goal,1/60,1.6,()=>false);
    expect(trail.needsRecovery(goal)).toBe(true);
    expect(trail.position.z).toBe(0);
    trail.reset({x:1,y:1,z:1},Math.PI);
    expect(trail.needsRecovery(goal)).toBe(false);
    trail.follow({x:5,y:1,z:1},1/60,1.6,()=>true);
    expect(trail.position.z).toBe(1);
  });
  it("ships the custom soldier with ground and flight clips",()=>{
    const bytes=readFileSync("public/GLBs/Characters/Soldiers/soldier.glb");
    const glb=JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
    const names=glb.animations.map((a:{name:string})=>a.name);
    expect(names).toEqual(expect.arrayContaining(["Walk_Loop","Sprint_Loop","fly","flyIdle","flyHoverUp"]));
    expect(glb.skins[0].joints.length).toBe(65);
  });
  it.each(["ualWalk","ualSprint"] as const)("keeps independent %s and Reese steps",gait=>{
    const a=new FootstepClock(),b=new FootstepClock();
    let frame=0;
    const clip={to:100,isPlaying:true,getCurrentFrame:()=>frame};
    const feet=[];
    for(frame=0;frame<=300;frame+=4){
      const foot=a.sample(clip,gait);
      if(foot!==null)feet.push(foot);
      b.sample(clip,"walk");b.reset();
    }
    expect(feet).toEqual([1,-1,1,-1,1,-1]);
  });
});
