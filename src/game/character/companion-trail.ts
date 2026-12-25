import type { Vec3 } from "../physics/rapier-world";

const distance = (a:Vec3,b:Vec3) => Math.hypot(a.x-b.x,a.z-b.z);

// Remember the leader's actual path through turns and doorways. No second
// world step or independent navigation mesh is needed for one companion.
export class CompanionTrail {
  private path:Vec3[]=[];
  private stalled=0;
  constructor(public position:Vec3,public yaw:number) {}

  reset(position:Vec3,yaw:number){
    this.path.length=0;
    this.stalled=0;
    this.position={...position};
    this.yaw=yaw;
  }

  follow(target:Vec3,dt:number,spacing:number,clear:(point:Vec3)=>boolean){
    const p=this.position;
    const last=this.path.at(-1);
    const gap=distance(p,target);
    if(!last||distance(last,target)>.32)this.path.push({...target});
    if(this.path.length>80)this.path.shift();
    while(this.path.length>1&&distance(p,this.path[0]!)<.22)this.path.shift();
    if(gap<spacing+.07){
      // Retain the last turn while the leader is within following distance.
      this.stalled=0;
      return 0;
    }
    const next=this.path[0]??target;
    const dx=next.x-p.x,dz=next.z-p.z;
    const length=Math.hypot(dx,dz);
    const speed=gap>spacing+4?10.8:gap>spacing+1.3?7.5:3.45;
    const travel=Math.min(speed*dt,gap-spacing,length);
    if(travel<.001)return 0;
    const step=travel/length;
    const candidate={x:p.x+dx*step,z:p.z+dz*step,y:p.y+(next.y-p.y)*step};
    if(!clear(candidate)){
      this.stalled+=dt;
      return 0;
    }
    this.stalled=0;
    this.yaw=Math.atan2(dx,dz);
    this.position=candidate;
    return travel/dt;
  }

  needsRecovery(target:Vec3){
    return distance(this.position,target)>24||this.stalled>1.25;
  }
}
