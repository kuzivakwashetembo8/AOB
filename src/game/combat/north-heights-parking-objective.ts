import {NORTH_HEIGHTS_PARKING_LOTS_010} from "@/game/experiments/north-heights-spatial-plan-010";

export const CARASPACE_LOT = NORTH_HEIGHTS_PARKING_LOTS_010[1]!;
const pursuitMargin = 25;

export function inCaraspaceTerritory(point: {x:number;z:number}, pursuing = false) {
  return withinCaraspaceLotMargin(point,pursuing?pursuitMargin:0);
}

export function withinCaraspaceLotMargin(point:{x:number;z:number},margin:number){
  return Math.abs(point.x-CARASPACE_LOT.x) <= CARASPACE_LOT.width/2+margin &&
    Math.abs(point.z-CARASPACE_LOT.z) <= CARASPACE_LOT.depth/2+margin;
}

export type ParkingCombatView = {
  health:number;remaining:number;phase:"approach"|"engaged"|"cleared"|"down";
};
export const initialParkingCombatView:ParkingCombatView={health:100,remaining:4,phase:"approach"};
