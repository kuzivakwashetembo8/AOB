import {REESE_AUTOMATIC_FIRE_INTERVAL_MS_001} from "../character/reese-automatic-fire-012";
import url from "./weapon.wav?inline";
import type {ReeseWeaponId001 as Gun} from "../weapons/gun-runtime-001";
import type {FootSurface} from "./character/character-audio-001";

export type Handling="equip"|"holster"|"remove"|"insert"|"empty"|"rack";
export interface ShotSpace {
  indoor:boolean;
  distance:number;
  floor:FootSurface;
  hit:{distance:number;surface:FootSurface}|null;
}
const profiles={
  p19:{take:0,gain:.76,rate:1.09},
  mpx9:{take:1,gain:.55,rate:1.21},
  m4a1:{take:2,gain:.69,rate:.92},
};
export function reportMix({distance,indoor}:Pick<ShotSpace,"distance"|"indoor">){
  const far=Math.max(0,distance-5);
  return {gain:1/(1+far*.081),cutoff:Math.max(820,11600/(1+far*.18)),
    delay:far/343,echo:indoor?.31:.12,reflection:indoor?.033:.146};
}
const floorTone:Record<FootSurface,[number,number]>={
  grass:[.12,820],wood:[.55,3100],concrete:[.82,7000],metal:[1,10500],
  tiles:[.96,9200],asphalt:[.65,4500],pavement:[.78,6200],
};

// Each six-round recording contains overlapping reports and bolt cycles.
// Web Audio keeps the cadence steady between render frames.
export const bursts={
  mpx9:{start:7.8,end:8.4,gain:.36},
  m4a1:{start:8.4,end:9,gain:.345},
};
type Automatic=keyof typeof bursts;
export class WeaponSounds {
  private bank?:AudioBuffer;
  private pending:Array<()=>void>=[];
  private live=new Set<AudioBufferSourceNode>();
  private burst?:{gun:Automatic;source:AudioBufferSourceNode;gain:GainNode;start:number};
  private dead=false;
  constructor(private ctx:AudioContext,private bus:AudioNode){
    const bytes=Uint8Array.from(atob(url.slice(url.indexOf(",")+1)),c=>c.charCodeAt(0));
    void ctx.decodeAudioData(bytes.buffer).then(b=>{
      if(this.dead)return;
      this.bank=b;
      for(const start of this.pending.splice(0))start();
    }).catch(()=>{this.pending.length=0;});
  }
  private play(index:number,volume:number,rate=1,delay=0,cutoff=12000,duration=.6){
    if(this.dead||this.live.size>=64)return;
    if(!this.bank){
      // The first equip gesture can also be the gesture unlocking Web Audio.
      const at=this.ctx.currentTime;
      if(this.pending.length<12)this.pending.push(()=>{
        if(this.ctx.currentTime-at<.35)this.play(index,volume,rate,delay,cutoff,duration);
      });
      return;
    }
    const ctx=this.ctx,source=ctx.createBufferSource(),gain=ctx.createGain();
    source.buffer=this.bank;source.playbackRate.value=rate;gain.gain.value=volume;
    const filter=cutoff<11000?ctx.createBiquadFilter():null;
    if(filter){
      filter.type="lowpass";filter.frequency.value=cutoff;filter.Q.value=-3;
      source.connect(filter);filter.connect(gain);
    }else source.connect(gain);
    gain.connect(this.bus);
    this.live.add(source);
    source.onended=()=>{
      source.disconnect();filter?.disconnect();gain.disconnect();this.live.delete(source);
    };
    source.start(ctx.currentTime+delay,index*.6,duration);
  }
  handle(gun:Gun,cue:Handling){
    const rate=profiles[gun].rate;
    switch(cue){
      case "equip":this.play(10,.12,rate);this.play(11,.3,rate,.16);break;
      case "holster":this.play(10,.15,.78*rate);this.play(6,.16,.76*rate,.18);break;
      case "remove":this.play(5,.38,.84*rate);this.play(10,.09,rate,.08);break;
      case "insert":this.play(4,.47,rate);break;
      case "rack":this.play(12,.38,rate);break;
      case "empty":this.play(6,.37,rate);break;
    }
  }
  private sustain(gun:Automatic,mix:ReturnType<typeof reportMix>){
    if(!this.bank||this.dead)return;
    const loop=bursts[gun],ctx=this.ctx;
    if(this.burst?.gun===gun){
      this.burst.gain.gain.setTargetAtTime(loop.gain*mix.gain,ctx.currentTime,.035);
      return;
    }
    this.release();
    const source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter();
    source.buffer=this.bank;
    source.loop=true;source.loopStart=loop.start;source.loopEnd=loop.end;
    source.playbackRate.value=100/REESE_AUTOMATIC_FIRE_INTERVAL_MS_001;
    filter.type="lowpass";filter.frequency.value=mix.cutoff;filter.Q.value=-3;
    gain.gain.value=loop.gain*mix.gain;
    source.connect(filter);filter.connect(gain);gain.connect(this.bus);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
    const start=ctx.currentTime+mix.delay;
    this.burst={gun,source,gain,start};
    source.start(start,loop.start);
  }
  release(immediate=false){
    if(!this.burst)return;
    const {source,gain,start}=this.burst;
    delete this.burst;
    const now=this.ctx.currentTime;
    if(immediate){source.stop(now);return;}
    // Even a quick tap has an audible attack. Never run into another cycle.
    const tail=Math.max(now,start+.04);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0,tail,.006);
    source.stop(tail+.024);
  }
  hostile(gun:Gun|"vesper"|"hit",distance:number){
    const level=.32/(1+distance*.08);
    if(gun==="hit")this.play(8,level,1.16);
    else{
      const shared=gun==="vesper"?"m4a1":gun;
      const p=profiles[shared],m=reportMix({distance,indoor:false});
      // Each confirmed burst round uses the same recording as the player's loop.
      if(shared==="p19")this.play(p.take,p.gain*m.gain,.97+Math.random()*.06,m.delay,m.cutoff);
      else {
        const loop=bursts[shared];
        this.play(loop.start/.6,loop.gain*m.gain,1,m.delay,m.cutoff,REESE_AUTOMATIC_FIRE_INTERVAL_MS_001/1000);
      }
      this.play(p.take,p.gain*m.gain*m.echo,.94,m.delay+m.reflection,2200);
    }
  }
  shot(gun:Gun,space:ShotSpace){
    const p=profiles[gun],m=reportMix(space);
    const t=m.delay,level=p.gain*m.gain,rate=.97+Math.random()*.06;
    if(gun==="p19"){
      this.release();
      this.play(p.take,level,rate,t,m.cutoff);
    }else if(this.bank)this.sustain(gun,m);
    else this.play(p.take,level,rate,t,m.cutoff);
    this.play(p.take,level*m.echo,rate*.94,t+m.reflection,Math.min(m.cutoff,space.indoor?5100:2200));
    if(space.indoor)this.play(p.take,level*.16,.89,t+.076,2600);
    if(space.distance<14){
      if(gun==="p19")this.play(3,.22*m.gain,p.rate,t+.036);
      const [amp,hz]=floorTone[space.floor];
      this.play(7,.17*amp*m.gain,rate*p.rate,t+.39+Math.random()*.09,hz);
    }
    if(space.hit){
      const {surface,distance}=space.hit;
      const [amp,hz]=floorTone[surface];
      this.play(surface==="metal"?8:9,(surface==="metal"?.23:.47)*amp*m.gain/(1+distance*.065),
        rate,t+.018+distance/343,hz);
    }
  }
  clear(){
    this.release(true);
    for(const source of this.live)source.stop();
    this.pending.length=0;this.live.clear();
  }
  dispose(){this.dead=true;this.clear();}
}
