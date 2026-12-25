import {FootstepClock} from "./footstep-clock";
export type FootSurface = "asphalt"|"pavement"|"grass"|"concrete"|"tiles"|"wood"|"metal";
export const FOOT_PROFILES: Record<FootSurface, {frequency:number;duration:number;level:number}> = {
 asphalt:{frequency:850,duration:.15,level:.19},
 pavement:{frequency:1150,duration:.12,level:.20},
 grass:{frequency:420,duration:.19,level:.13},
 concrete:{frequency:1450,duration:.11,level:.22},
 tiles:{frequency:2300,duration:.09,level:.19},
 wood:{frequency:620,duration:.14,level:.23},
 metal:{frequency:3100,duration:.10,level:.17},
};
export function northHeightsFootSurface(x:number,z:number,interior:boolean):FootSurface {
 if(interior)return "tiles";
 const distance=(v:number)=>Math.abs(v-Math.max(-320,Math.min(320,Math.round(v/64)*64)));
 const d=Math.min(distance(x),distance(z));
 return d<=4?"asphalt":d<=7.75?"pavement":"grass";
}
export type CharacterAudioFrame={dt:number;grounded:boolean;verticalVelocity:number;surface:FootSurface};
export type CharacterCue={kind:"step"|"jump"|"land";strength:number;surface:FootSurface;side:number};
export class CharacterAudioState {
 readonly footsteps=new FootstepClock();
 private previousGrounded:boolean|null=null;
 private fallSpeed=0;
 private airTime=0;
 reset(){this.footsteps.reset();this.previousGrounded=null;this.fallSpeed=0;this.airTime=0;}
 update(frame:CharacterAudioFrame):CharacterCue|null {
  const dt=Math.max(0,Math.min(.1,frame.dt));
  const previous=this.previousGrounded;this.previousGrounded=frame.grounded;
  if(!frame.grounded){
   this.airTime+=dt;this.fallSpeed=Math.max(this.fallSpeed,-frame.verticalVelocity);
   return previous===true&&frame.verticalVelocity>1?{kind:"jump",strength:.45,surface:frame.surface,side:0}:null;
  }
  if(previous===false){
   const strength=Math.min(1,this.fallSpeed/10),air=this.airTime;
   this.fallSpeed=0;this.airTime=0;
   if(air>.12&&strength>.15)return {kind:"land",strength,surface:frame.surface,side:0};
  }
  return null;
 }
}
