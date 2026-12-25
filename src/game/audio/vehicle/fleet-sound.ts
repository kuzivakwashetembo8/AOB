import type {VehicleAudioTelemetry021 as Car} from "./vehicle-audio-model-021";
import {engineLoops} from "./car-sounds";

// Artistic tuning of the shared recordings. Pitch at idle, pitch rise under
// load, intake brightness, exhaust resonance (Hz), exhaust send and cabin cutoff.
function tune(idle:number,rise:number,brightness:number,pipe:number,send:number,cabin:number){
  return {idle,rise,brightness,pipe,send,cabin};
}
export const fleetTones={
  cybertruck:tune(0,0,0,0,0,1100),
  bmw:tune(.98,1.12,1.14,185,.48,1550),
  revuelto:tune(1.26,1.55,1.48,288,.64,2200),
  temerario:tune(1.09,1.37,1.32,226,.7,2120),
  defender:tune(.84,.82,.84,121,.38,1420),
  rover:tune(.88,.94,.79,136,.45,1040),
  hilux:tune(.8,.87,1.04,149,.36,1860),
  dodge:tune(.78,1.06,.98,109,.77,1630),
  mustang:tune(.86,1.18,1.06,125,.86,1900),
  sedan:tune(1,1,1,171,.25,1470),
  hatchback:tune(1.16,1.16,1.17,238,.28,1850),
  kango:tune(.93,.9,.94,159,.32,2020),
  taxi:tune(.97,.96,.89,180,.19,1320),
};
const aliases=new Map<string,keyof typeof fleetTones>([
  ["gtd-veh006-mercer-range-rover","rover"],["gtd-veh008-mercer-toyota-hilux","hilux"],
  ["gtd-veh009-mercer-land-rover-defender","defender"],["gtd-veh010-mercer-dodge-hp","dodge"],
  ["gtd-veh014-mercer-lamborghini-temerario","temerario"],
  ["gtd-traffic-sedan-013","sedan"],["gtd-traffic-hatchback-013","hatchback"],
  ["gtd-traffic-taxi-014","taxi"],["gtd-traffic-kango-015","kango"],
]);
export function fleetTone(id="sedan"){
  return fleetTones[aliases.get(id)??(Object.hasOwn(fleetTones,id)?id as keyof typeof fleetTones:"sedan")];
}
export const roadMix={
  asphalt:{hz:1,level:1},pavement:{hz:1.42,level:1.29},
  concrete:{hz:1.18,level:1.09},grass:{hz:.42,level:2.15},
};
export type Road=keyof typeof roadMix;
const unit=(x:number)=>Math.max(0,Math.min(1,x));
export function roadForces(car:Car,last:Car|undefined,dt:number){
  const speed=Math.abs(car.signedSpeedMps);
  const prior=last?.id===car.id?last:undefined;
  const delta=car.heading-(prior?.heading??car.heading);
  const turn=Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta)));
  const lateral=turn*speed/Math.max(.02,dt);
  const braking=car.signedSpeedMps>0?car.braking:car.throttle;
  const slip=unit((speed-2)/4)*unit(Math.max(braking,(lateral-4)/4));
  const kerb=(a?:Road,b?:Road)=>(a==="pavement"&&b==="asphalt")||(b==="pavement"&&a==="asphalt");
  return {wind:unit((speed-5)/5.4)**2,slip,
    bump:speed>.35&&(kerb(prior?.front,car.front)||kerb(prior?.rear,car.rear)),
    lift:!!prior&&prior.throttle>.65&&car.throttle<.2&&speed>4};
}

// A single set of road effects follows the occupied car, even in dense traffic.
export class Cabin {
  private last:Car|undefined;
  private bumpAt=0;
  private liftAt=0;
  private air:GainNode;
  private scrub:GainNode;
  private squeal:GainNode;
  private tyre:BiquadFilterNode;
  private noise:AudioBufferSourceNode;
  constructor(private ctx:AudioContext,private bus:AudioNode,buffer:AudioBuffer){
    this.noise=ctx.createBufferSource();this.noise.buffer=buffer;this.noise.loop=true;
    const band=(hz:number,q:number)=>{
      const f=ctx.createBiquadFilter(),g=ctx.createGain();
      f.type="bandpass";f.frequency.value=hz;f.Q.value=q;g.gain.value=0;
      this.noise.connect(f);f.connect(g);g.connect(bus);
      return {f,g};
    };
    this.air=band(480,.54).g;
    this.scrub=band(1580,.85).g;
    const tyre=band(920,38);
    this.tyre=tyre.f;this.squeal=tyre.g;
    this.noise.start();
  }
  private pulse(hz:number,end:number,volume:number,length:number,delay=0){
    const ctx=this.ctx,t=ctx.currentTime+delay,o=ctx.createOscillator(),g=ctx.createGain();
    o.type="triangle";o.frequency.setValueAtTime(hz,t);
    o.frequency.exponentialRampToValueAtTime(end,t+length);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(volume,t+.009);
    g.gain.exponentialRampToValueAtTime(.0001,t+length);
    o.connect(g);g.connect(this.bus);o.start(t);o.stop(t+length);
    o.onended=()=>{o.disconnect();g.disconnect();};
  }
  power(enter:boolean,id:string,bank:AudioBuffer|null){
    const p=fleetTone(id);
    if(!p.pipe){
      this.pulse(enter?235:620,enter?750:185,.046,.55,enter?.63:0);
      return;
    }
    if(!bank)return;
    const ctx=this.ctx,t=ctx.currentTime+(enter?.56:0),loop=engineLoops[0];
    const s=ctx.createBufferSource(),g=ctx.createGain();
    s.buffer=bank;s.loop=true;s.loopStart=loop.start;s.loopEnd=loop.end;
    s.playbackRate.setValueAtTime(p.idle*(enter?.33:1),t);
    s.playbackRate.exponentialRampToValueAtTime(p.idle*(enter?1.34:.23),t+.43);
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(.34,t+.04);
    if(enter){
      for(const d of [.1,.21,.3]){
        g.gain.linearRampToValueAtTime(.09,t+d);
        g.gain.linearRampToValueAtTime(.38,t+d+.035);
      }
    }
    g.gain.linearRampToValueAtTime(0,t+.54);
    s.connect(g);g.connect(this.bus);s.start(t);s.stop(t+.55);
    s.onended=()=>{s.disconnect();g.disconnect();};
  }
  update(car:Car|undefined,dt:number){
    if(!car&&!this.last)return;
    const t=this.ctx.currentTime;
    const forces=car?roadForces(car,this.last,dt):undefined;
    this.last=car;
    const soft=car?.front==="grass";
    const slip=forces?.slip??0;
    this.air.gain.setTargetAtTime((forces?.wind??0)*.085,t,.19);
    this.scrub.gain.setTargetAtTime(slip*.18,t,.055);
    this.squeal.gain.setTargetAtTime(soft?0:slip*.69,t,.06);
    this.tyre.frequency.setTargetAtTime(705+Math.abs(car?.signedSpeedMps??0)*54+33*Math.sin(t*37),t,.028);
    if(!car||!forces)return;
    if(forces.bump&&t>=this.bumpAt){
      this.bumpAt=t+.13;
      this.pulse(210,63,.16,.15);
      this.pulse(104,46,.087,.24,.065);
    }
    const p=fleetTone(car.modelId);
    if(forces.lift&&p.send&&t>=this.liftAt){
      this.liftAt=t+.42;
      this.pulse(p.pipe*1.45,p.pipe*.55,.125*p.send,.12);
      this.pulse(p.pipe,p.pipe*.48,.078*p.send,.095,.084);
    }
  }
  dispose(){this.noise.stop();this.noise.disconnect();}
}
