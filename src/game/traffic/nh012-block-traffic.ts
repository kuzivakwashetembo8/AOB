/** A block's perimeter and its four junctions' adjoining road approaches.
 * Only these directed lanes are eligible for ordinary ambient traffic. */
import {NORTH_HEIGHTS_COORDS} from "@/game/world-generation/north-heights-location-009";
import type {TrafficGraph012} from "./nh012-lane-network";

export const NH012_BLOCK_CARS=8;
// One fixed source model slot in each full active ambient block.
export const NH012_CYBERTRUCK_MODEL="cybertruck" as const;
export const NH012_TRANSITION_CARS=8;
export const NH012_BLOCK_TOTAL=NH012_BLOCK_CARS+NH012_TRANSITION_CARS;
const BLOCK_HYSTERESIS=3;

export interface NH012BlockZone {
  ix:number;iz:number;
  edges:ReadonlySet<string>;
  entries:readonly string[];
  exits:ReadonlySet<string>;
}

export function nh012BlockZone(graph:TrafficGraph012,player:{x:number;z:number},
  previous:NH012BlockZone|null=null):NH012BlockZone {
  const origin=NORTH_HEIGHTS_COORDS[0]!;
  const size=NORTH_HEIGHTS_COORDS[1]!-origin;
  const index=(v:number)=>Math.max(0,Math.min(9,Math.floor((v-origin)/size)));
  if(previous&&player.x>=origin+previous.ix*size-BLOCK_HYSTERESIS&&
     player.x<=origin+(previous.ix+1)*size+BLOCK_HYSTERESIS&&
     player.z>=origin+previous.iz*size-BLOCK_HYSTERESIS&&
     player.z<=origin+(previous.iz+1)*size+BLOCK_HYSTERESIS)return previous;
  const ix=index(player.x),iz=index(player.z);
  if(previous?.ix===ix&&previous.iz===iz)return previous;
  const corner=(id:string)=>{
    const n=graph.nodes.get(id)!;
    return n.ix>=ix&&n.ix<=ix+1&&n.iz>=iz&&n.iz<=iz+1;
  };
  const edges=new Set<string>(),entries:string[]=[],exits=new Set<string>();
  for(const e of graph.edges.values()){
    const from=corner(e.from),to=corner(e.to);
    if(!from&&!to)continue;
    edges.add(e.id);
    if(!from&&to)entries.push(e.id);
    if(from&&!to)exits.add(e.id);
  }
  return {ix,iz,edges,entries,exits};
}
