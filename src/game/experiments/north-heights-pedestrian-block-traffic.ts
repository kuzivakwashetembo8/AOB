/** Local pedestrian residency over the real sidewalk/crossing graph.
 * The active block and its adjoining street approaches follow the same
 * 64 m grid and 3 m boundary hysteresis as NH012 vehicle traffic. */
import {NORTH_HEIGHTS_COORDS} from "@/game/world-generation/north-heights-location-009";
import type {PedGraph001,PedLink001,PedNode001,PedPoint001} from "./north-heights-pedestrian-graph-001";

export const PED_BLOCK_ACTIVE=8;
export const PED_BLOCK_TRANSITION=8;
export const PED_BLOCK_TOTAL=PED_BLOCK_ACTIVE+PED_BLOCK_TRANSITION;
export interface PedBlockZone {
 ix:number;iz:number;graph:PedGraph001;
 starts:readonly string[];goals:readonly string[];
 exits:ReadonlySet<string>;
}
export function pedestrianBlockZone(graph:PedGraph001,player:PedPoint001,
 previous:PedBlockZone|null=null):PedBlockZone{
 const origin=NORTH_HEIGHTS_COORDS[0]!,size=NORTH_HEIGHTS_COORDS[1]!-origin;
 const index=(v:number)=>Math.max(0,Math.min(9,Math.floor((v-origin)/size)));
 if(previous&&player.x>=origin+previous.ix*size-3&&
    player.x<=origin+(previous.ix+1)*size+3&&
    player.z>=origin+previous.iz*size-3&&player.z<=origin+(previous.iz+1)*size+3)return previous;
 const ix=index(player.x),iz=index(player.z);
 if(previous?.ix===ix&&previous.iz===iz)return previous;
 const minX=origin+ix*size,maxX=minX+size,minZ=origin+iz*size,maxZ=minZ+size;
 const core=(n:PedPoint001)=>n.x>=minX&&n.x<=maxX&&n.z>=minZ&&n.z<=maxZ;
 const nearBorder=(v:number,lo:number,hi:number)=>Math.min(Math.abs(v-lo),Math.abs(v-hi))<=12;
 const allowed=(n:PedNode001)=>{
   // Doorways and park interiors belong to their own active block only.
   if(n.kind==="entrance"||n.kind==="park")return core(n);
   if(n.x>=minX-12&&n.x<=maxX+12&&n.z>=minZ-12&&n.z<=maxZ+12)return true;
   // Project the cross onto both paved sides of each existing road.
   return (n.x>=minX-size&&n.x<=maxX+size&&nearBorder(n.z,minZ,maxZ))||
     (n.z>=minZ-size&&n.z<=maxZ+size&&nearBorder(n.x,minX,maxX));
 };
 const nodes=new Map([...graph.nodes].filter(([,n])=>allowed(n)));
 const links=new Map<string,PedLink001[]>();
 const exits=new Set<string>();
 for(const [id,n] of nodes){
   const all=graph.links.get(id)??[];
   links.set(id,all.filter(e=>nodes.has(e.to)));
   if((n.kind==="corner"||n.kind==="sidewalk")&&
      (n.x<minX-12||n.x>maxX+12||n.z<minZ-12||n.z>maxZ+12)&&
      all.some(e=>e.kind==="sidewalk"&&!nodes.has(e.to)))exits.add(id);
 }
 const entrances=new Map([...graph.entrances].filter(([,id])=>nodes.has(id)));
 const local:PedGraph001={nodes,links,entrances,parks:graph.parks.filter(id=>nodes.has(id)),
   crossings:[...links.values()].flat().filter(e=>e.kind==="crossing").length/2,
   unreachable:[]};
 const starts=[...nodes.values()].filter(n=>n.kind!=="park"&&
    (links.get(n.id)??[]).some(e=>e.kind==="sidewalk"||e.kind==="entrance")).map(n=>n.id);
 const goals=[...new Set([...entrances.values(),...exits])];
 return {ix,iz,graph:local,starts,goals,exits};
}

export interface PedCrossingVehicle extends PedPoint001 {
 heading:number;speed:number;length:number;
}
/** Look ahead only at the local fleet. Existing reciprocal solid occupancy
 * continues to own every physical step after a person enters the crossing. */
export function pedestrianCrossingClear(from:PedPoint001,to:PedPoint001,
 cars:readonly PedCrossingVehicle[]):boolean{
 const dx=to.x-from.x,dz=to.z-from.z,len2=dx*dx+dz*dz;
 const distance=(x:number,z:number)=>{
   const t=len2>0?Math.max(0,Math.min(1,((x-from.x)*dx+(z-from.z)*dz)/len2)):0;
   return Math.hypot(x-from.x-t*dx,z-from.z-t*dz);
 };
 for(const car of cars){
   const radius=car.length/2+.6;
   const speed=Number.isFinite(car.speed)?car.speed:0;
   if(distance(car.x,car.z)>radius+Math.abs(speed)*3+.5)continue;
   // 3-second bounded approach prediction, including a stationary car in
   // the crossing and signed reverse motion of the controlled vehicle.
   for(let step=0;step<=12;step++){
     const travel=speed*step*.25;
     if(distance(car.x+Math.sin(car.heading)*travel,car.z+Math.cos(car.heading)*travel)<=radius+.4)
       return false;
   }
 }
 return true;
}
