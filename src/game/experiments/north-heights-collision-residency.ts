/** P1: exact upper-floor groups only. All other physics remains permanent.
 * Visual meshes, traffic SAT barriers, and the simulation clock are untouched. */
import type {StaticCollisionHandle,Vec3} from "@/game/physics/rapier-world";
export type UpperFloorPart={x:number;z:number;halfX:number;halfZ:number;yaw:number};
export type UpperFloorPlan={id:string;baseY:number;floorHeight:number;floors:number;parts:readonly UpperFloorPart[]};
export type UpperFloorBox={position:Vec3;halfExtents:Vec3;yaw:number};
export function upperFloorBoxes(plan:UpperFloorPlan,floor:number):UpperFloorBox[]{
 if(!Number.isInteger(floor)||floor<2||floor>plan.floors)return [];
 const y=plan.baseY+(floor-1)*plan.floorHeight;
 return plan.parts.map(p=>({position:{x:p.x,y,z:p.z},
  halfExtents:{x:p.halfX,y:.07,z:p.halfZ},yaw:p.yaw}));
}
type Bounds={minX:number;maxX:number;minZ:number;maxZ:number};
type IndexedPlan=UpperFloorPlan&{bounds:Bounds};
type Group={plan:UpperFloorPlan;floor:number};
type Resident={handles:StaticCollisionHandle[];neededAt:number};
const CELL=64;
const CAPSULE_REACH=1.25; // 0.90m capsule extent + skin/autostep/snap allowance
const HORIZONTAL_REACH=1.25;
const KEEP_MS=2000;
const key=(plan:UpperFloorPlan,floor:number)=>plan.id+":"+floor;
const cell=(v:number)=>Math.floor(v/CELL);
const cellKey=(x:number,z:number)=>x+":"+z;
const finitePoint=(p:Vec3)=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.z);
function boundsOf(plan:UpperFloorPlan):Bounds{
 const b={minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity};
 for(const p of plan.parts){
  const c=Math.abs(Math.cos(p.yaw)),s=Math.abs(Math.sin(p.yaw));
  const hx=c*p.halfX+s*p.halfZ,hz=s*p.halfX+c*p.halfZ;
  b.minX=Math.min(b.minX,p.x-hx);b.maxX=Math.max(b.maxX,p.x+hx);
  b.minZ=Math.min(b.minZ,p.z-hz);b.maxZ=Math.max(b.maxZ,p.z+hz);
 }
 return b;
}
export class NorthHeightsFloorResidency{
 private readonly plans=new Map<string,IndexedPlan>();
 private readonly cells=new Map<string,IndexedPlan[]>();
 private readonly resident=new Map<string,Resident>();
 private pinned=new Map<string,Group>();
 private allocations=0;private releases=0;private commits=0;
 private failed=false;private disposed=false;
 constructor(plans:readonly UpperFloorPlan[],
  private readonly add:(box:UpperFloorBox)=>StaticCollisionHandle,
  private readonly commit:()=>void,
  private readonly onError:(error:unknown)=>void,
  private readonly now:()=>number=()=>performance.now()){
  for(const plan of plans){
   if(!plan.parts.length||plan.floors<2)continue;
   if(!Number.isFinite(plan.baseY)||!Number.isFinite(plan.floorHeight)||plan.floorHeight<=0)
    throw Error("NH-P1 invalid upper-floor plan: "+plan.id);
   const indexed={...plan,bounds:boundsOf(plan)};
   this.plans.set(plan.id,indexed);
   const b=indexed.bounds;
   for(let x=cell(b.minX);x<=cell(b.maxX);x++)for(let z=cell(b.minZ);z<=cell(b.maxZ);z++){
    const k=cellKey(x,z),entries=this.cells.get(k);
    if(entries)entries.push(indexed);else this.cells.set(k,[indexed]);
   }
  }
 }
 get stats(){
  return {residentGroups:this.resident.size,pinnedGroups:this.pinned.size,
   allocations:this.allocations,releases:this.releases,commits:this.commits};
 }
 private require(desired:Map<string,Group>,plan:UpperFloorPlan,first:number,last:number){
  for(let floor=Math.max(2,first);floor<=Math.min(plan.floors,last);floor++)
   desired.set(key(plan,floor),{plan,floor});
 }
 private synchronize(desired:Map<string,Group>,release:boolean):boolean{
  if(this.failed||this.disposed)return false;
  const at=this.now(),created:string[]=[];
  let changed=false;
  try{
   // Install complete groups before releasing anything supporting the old pose.
   for(const [k,group] of desired){
    const prior=this.resident.get(k);
    if(prior){prior.neededAt=at;continue;}
    const handles:StaticCollisionHandle[]=[];
    try{for(const box of upperFloorBoxes(group.plan,group.floor))handles.push(this.add(box));}
    catch(error){for(const h of handles.reverse())h.dispose();throw error;}
    this.resident.set(k,{handles,neededAt:at});created.push(k);
    this.allocations++;changed=true;
   }
   if(release){
    for(const [k,entry] of this.resident){
     if(desired.has(k)||at-entry.neededAt<KEEP_MS)continue;
     for(const h of entry.handles.reverse())h.dispose();
     this.resident.delete(k);this.releases++;changed=true;
    }
   }
   // One existing Rapier synchronization boundary for a topology batch,
   // never one world step per box or per unchanged simulation tick.
   if(changed){this.commit();this.commits++;}
   return true;
  }catch(error){
   for(const k of created.reverse()){
    const entry=this.resident.get(k);
    if(entry)for(const handle of entry.handles.reverse())handle.dispose();
    this.resident.delete(k);this.releases++;
   }
   this.failed=true;this.onError(error);return false;
  }
 }
 /** Swept physical capsule, not the camera. Include neighboring floor heights
  * plus the entire predicted vertical path; broad-phase lookup uses exact
  * rotated part bounds, not lot-center distance or a fixed floor index. */
 prepare(from:Vec3|null,to:Vec3|null=from):boolean{
  if(this.failed||this.disposed)return false;
  const desired=new Map(this.pinned);
  if(from&&to){
   if(!finitePoint(from)||!finitePoint(to))return false;
   const bounds={minX:Math.min(from.x,to.x)-HORIZONTAL_REACH,maxX:Math.max(from.x,to.x)+HORIZONTAL_REACH,
    minZ:Math.min(from.z,to.z)-HORIZONTAL_REACH,maxZ:Math.max(from.z,to.z)+HORIZONTAL_REACH};
   const seen=new Set<string>();
   for(let x=cell(bounds.minX);x<=cell(bounds.maxX);x++)for(let z=cell(bounds.minZ);z<=cell(bounds.maxZ);z++){
    for(const plan of this.cells.get(cellKey(x,z))??[]){
     if(seen.has(plan.id))continue;
     seen.add(plan.id);
     const b=plan.bounds;
     if(b.minX>bounds.maxX||b.maxX<bounds.minX||b.minZ>bounds.maxZ||b.maxZ<bounds.minZ)continue;
     const low=Math.min(from.y,to.y)-CAPSULE_REACH-plan.floorHeight-.07;
     const high=Math.max(from.y,to.y)+CAPSULE_REACH+plan.floorHeight+.07;
     const first=2+Math.ceil((low-(plan.baseY+plan.floorHeight))/plan.floorHeight);
     const last=2+Math.floor((high-(plan.baseY+plan.floorHeight))/plan.floorHeight);
     this.require(desired,plan,first,last);
    }
   }
  }
  return this.synchronize(desired,true);
 }
 /** Pin source, destination and their immediate neighbors before closing doors.
  * The capsule is disabled during travel, so no intermediate rings need bodies. */
 pinLift(buildingId:string,from:number,to:number):boolean{
  if(this.failed||this.disposed)return false;
  const plan=this.plans.get(buildingId);
  if(!plan||!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<1||from>plan.floors||to>plan.floors)return false;
  const next=new Map<string,Group>();
  this.require(next,plan,from-1,from+1);
  this.require(next,plan,to-1,to+1);
  if(!this.synchronize(next,false))return false;
  this.pinned=next;return true;
 }
 /** Keep both pin sets until the actual passenger position is collision-ready. */
 finishLift(position:Vec3):boolean{
  if(!this.prepare(position))return false;
  // The lift installed its destination deck/threshold after the pin. Publish
  // the new deck before the caller enables the capsule or resumes walking.
  try{this.commit();this.commits++;}
  catch(error){this.failed=true;this.onError(error);return false;}
  this.pinned.clear();
  return true;
 }
 get hasLiftPins(){return this.pinned.size>0;}
 dispose(){
  if(this.disposed)return;this.disposed=true;
  for(const entry of Array.from(this.resident.values()).reverse())
   for(const handle of entry.handles.reverse())handle.dispose();
  this.resident.clear();this.pinned.clear();this.cells.clear();this.plans.clear();
 }
}
