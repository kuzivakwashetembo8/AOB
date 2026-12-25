import {Cabin,fleetTone,roadMix} from "./fleet-sound";
import {MotionSounds} from "../character/motion-sounds";
import {crashOffset,decodeCarSounds,engineLoops,engineMix} from "./car-sounds";
import {ShoeSteps} from "../character/shoe-steps";
import {FOOT_PROFILES,type CharacterCue} from "../character/character-audio-001";
/** GTD-AUDIO-021: real-time vehicle sound renderer for NH012 traffic.
 * The offline game includes the shared engine and collision samples.
 * This module is never the owner of vehicle movement, traffic or radio.
 */
import {
  acousticStep021,generateAudioNoise021,selectAudibleVehicles021,
  type AcousticState021,type VehicleAudioTelemetry021,type VehicleAudioListener021,
} from "./vehicle-audio-model-021";

export interface ProceduralVehicleSoundSettings021 {
  master:number;effects:number;muted:boolean;
}
type EnginePartial021={state:AcousticState021;lastSpeed:number};
const bounded=(v:number,a:number,b:number)=>Number.isFinite(v)?Math.max(a,Math.min(b,v)):a;
const fade=(param:AudioParam,level:number,time:number,tau=.055)=>
  param.setTargetAtTime(level,time,tau);

/** Stable audio graph per audible traffic identity, NOT one graph per 125 cars. */
class ProceduralVoice021 {
  readonly panner:PannerNode;
  readonly output:GainNode;
  private readonly pipe:BiquadFilterNode;
  private readonly exhaust:GainNode;
  private readonly motors:OscillatorNode[]=[];
  private readonly motorGain:GainNode;
  readonly engineFilter:BiquadFilterNode;
  readonly engines:AudioBufferSourceNode[]=[];
  readonly engineGain:GainNode[]=[];
  readonly rollingGain:GainNode;
  readonly rollingSource:AudioBufferSourceNode;
  readonly rollingFilter:BiquadFilterNode;
  private isPlayer=false;
  private dead=false;
  private startingUntil=0;
  private switchedOff=false;
  private tone:AcousticState021|undefined;
  private lastSpeed=0;
  private readonly tuning:number;
  constructor(
    readonly id:string,
    private readonly ctx:AudioContext,
    private readonly playerBus:AudioNode,
    private readonly trafficBus:AudioNode,
    noise:AudioBuffer,bank:AudioBuffer,modelId?:string,
  ){
    this.output=ctx.createGain();this.output.gain.value=0;
    this.panner=ctx.createPanner();
    this.panner.panningModel="equalpower";
    this.panner.distanceModel="inverse";
    this.panner.refDistance=4;
    this.panner.maxDistance=90;
    this.panner.rolloffFactor=1.45;
    this.output.connect(this.panner);
    this.panner.connect(trafficBus);
    this.engineFilter=ctx.createBiquadFilter();
    this.engineFilter.type="lowpass";this.engineFilter.frequency.value=420;
    this.engineFilter.Q.value=.35;this.engineFilter.connect(this.output);
    // Give nearby vehicles distinct phases and small stable pitch differences.
    let seed=17;
    for(const ch of id)seed=(seed*31+ch.charCodeAt(0))>>>0;
    this.tuning=.975+(seed%101)*.0005;
    this.pipe=ctx.createBiquadFilter();this.pipe.type="bandpass";this.pipe.Q.value=1.8;
    this.exhaust=ctx.createGain();this.exhaust.gain.value=0;
    this.engineFilter.connect(this.pipe);this.pipe.connect(this.exhaust);this.exhaust.connect(this.output);
    this.motorGain=ctx.createGain();this.motorGain.gain.value=0;
    if(!fleetTone(modelId).pipe){
      this.motorGain.connect(this.output);
      for(const type of ["sine","triangle"] as const){
        const osc=ctx.createOscillator();osc.type=type;osc.frequency.value=90;
        osc.connect(this.motorGain);osc.start();this.motors.push(osc);
      }
    }else for(const loop of engineLoops){
      const source=ctx.createBufferSource();
      source.buffer=bank;source.loop=true;
      source.loopStart=loop.start;source.loopEnd=loop.end;
      const gain=ctx.createGain();gain.gain.value=0;
      source.connect(gain);gain.connect(this.engineFilter);
      source.start(ctx.currentTime,loop.start+(loop.end-loop.start)*((seed*137)%997)/997);
      this.engines.push(source);this.engineGain.push(gain);
    }
    this.rollingSource=ctx.createBufferSource();
    this.rollingSource.buffer=noise;
    this.rollingSource.loop=true;
    this.rollingFilter=ctx.createBiquadFilter();
    this.rollingFilter.type="bandpass";
    this.rollingFilter.frequency.value=400;
    this.rollingFilter.Q.value=.28;
    this.rollingGain=ctx.createGain();
    this.rollingGain.gain.value=0;
    this.rollingSource.connect(this.rollingFilter);
    this.rollingFilter.connect(this.rollingGain);
    this.rollingGain.connect(this.output);
    this.rollingSource.start();
  }
  update(input:VehicleAudioTelemetry021,dt:number):void{
    if(this.dead)return;
    const now=this.ctx.currentTime;
    if(this.isPlayer!==input.isPlayer){
      this.isPlayer=input.isPlayer;
      this.switchedOff=!input.isPlayer;
      this.startingUntil=input.isPlayer?now+.87:0;
      this.panner.disconnect();
      this.panner.connect(input.isPlayer?this.playerBus:this.trafficBus);
    }
    // Audio "gear" and engine RPM are *virtual estimates*; they do not feed
    // back to the authoritative NH012 traffic simulator.
    let throttle=bounded(input.throttle,0,1);
    if(!throttle&&this.tone&&input.braking===0){
      const accel=(Math.abs(input.signedSpeedMps)-this.lastSpeed)/Math.max(.02,dt);
      throttle=bounded(accel/3,0,1);
    }
    this.tone=acousticStep021({...input,throttle},this.tone,dt);
    this.lastSpeed=Math.abs(input.signedSpeedMps);
    const {roadLevel}=this.tone;
    const mix=engineMix(this.tone);
    const p=fleetTone(input.modelId);
    if(this.motors.length){
      // Direct drive follows road speed continuously across virtual gear changes.
      const hz=88+this.lastSpeed*37;
      fade(this.motors[0]!.frequency,hz,now);
      fade(this.motors[1]!.frequency,hz*2.015,now);
      fade(this.motorGain.gain,.012+.038*roadLevel+.041*throttle,now);
    }else{
      const hz=39*p.idle+(mix.hz-39)*p.rise;
      for(let i=0;i<engineLoops.length;i++){
        const rate=bounded(this.tuning*hz/engineLoops[i]!.hz,.5,2.55);
        fade(this.engines[i]!.playbackRate,rate,now,.055);
        fade(this.engineGain[i]!.gain,mix.gains[i]!,now,.065);
      }
      fade(this.engineFilter.frequency,Math.min(mix.cutoff*p.brightness,input.isPlayer?p.cabin:9000),now,.07);
      fade(this.pipe.frequency,p.pipe*(1+.00013*(this.tone.rpm-850)),now,.055);
      fade(this.exhaust.gain,p.send*(.32+this.tone.load),now,.065);
    }
    const front=roadMix[input.front??"asphalt"],rear=roadMix[input.rear??"asphalt"];
    fade(this.rollingFilter.frequency,(230+roadLevel*1200)*(front.hz+rear.hz)/2,now);
    fade(this.rollingGain.gain,roadLevel*(.04+.028*roadLevel)*(front.level+rear.level)/2,now);
    if(this.lastSpeed>.35){this.switchedOff=false;this.startingUntil=0;}
    const silent=(input.parked&&!input.isPlayer)||this.switchedOff||now<this.startingUntil;
    fade(this.output.gain,silent?0:mix.volume*(input.isPlayer?.88:.32),now,.085);
    this.panner.positionX.setTargetAtTime(input.x,now,.045);
    this.panner.positionY.setTargetAtTime(input.y+.65,now,.045);
    this.panner.positionZ.setTargetAtTime(input.z,now,.045);
  }
  stop():void{
    if(this.dead)return;this.dead=true;
    const now=this.ctx.currentTime;
    fade(this.output.gain,0,now,.035);
    const ending=now+.18;
    // Sources can start only once. Stop on eviction and recreate on promotion;
    // cached generated noise buffer itself is safely reusable.
    for(const source of this.engines){try{source.stop(ending);}catch{/* closed context */}}
    this.motors.forEach(o=>o.stop(ending));
    try{this.rollingSource.stop(ending);}catch{/* closed context */}
    this.rollingSource.onended=()=>{
      this.engines.forEach(node=>node.disconnect());
      this.engineGain.forEach(node=>node.disconnect());
      this.motors.forEach(o=>o.disconnect());this.motorGain.disconnect();
      this.exhaust.disconnect();this.pipe.disconnect();
      this.engineFilter.disconnect();
      this.rollingFilter.disconnect();
      this.rollingGain.disconnect();
      this.output.disconnect();
      this.panner.disconnect();
    };
  }
}
export class ProceduralVehicleAudio021 {
  private ctx:AudioContext|null=null;
  private cabin:Cabin|undefined;
  private windows:BiquadFilterNode|undefined;
  private occupant:string|null=null;
  private playerBus:GainNode|null=null;
  private trafficBus:GainNode|null=null;
  private masterBus:GainNode|null=null;
  private noise:AudioBuffer|null=null;
  private carBank:AudioBuffer|null=null;
  private nextCrash=0;
  private nextPlayerCrash=0;
  private motion:MotionSounds|null=null;
  private shoes:ShoeSteps|null=null;
  private automaticFireSource:AudioBufferSourceNode|null=null;
  private automaticFireGain:GainNode|null=null;
  private automaticFireFilter:BiquadFilterNode|null=null;
  private voices=new Map<string,ProceduralVoice021>();
  private enabled=false;
  private closed=false;
  private paused=false;
  private hidden=false;
  private volume:ProceduralVehicleSoundSettings021={master:80,effects:85,muted:false};
  private selectionElapsed=.2;
  private selections:string[]=[];
  private readonly lastHorn=new Map<string,number>();
  private readonly budget:number;
  constructor(mobile:boolean){this.budget=mobile?3:6;}
  get isUnlocked():boolean{return !!this.ctx&&this.enabled&&this.ctx.state==="running";}
  get statistics(){return {
    active:this.voices.size,budget:this.budget,
    context:this.ctx?.state??"not-created",
  }; }
  /** Must be called synchronously from an actual keyboard/pointer game action.
   * Never construct an AudioContext at module import or during scene loading. */
  unlockFromGesture():void{
    if(this.closed)return;
    try{
      if(!this.ctx){
        const ctx=new AudioContext({latencyHint:"interactive"});
        this.ctx=ctx;
        const comp=ctx.createDynamicsCompressor();
        comp.threshold.value=-18;comp.knee.value=16;
        comp.ratio.value=3;comp.attack.value=.006;comp.release.value=.21;
        this.masterBus=ctx.createGain();
        this.playerBus=ctx.createGain();
        this.trafficBus=ctx.createGain();
        this.playerBus.gain.value=.75;
        this.trafficBus.gain.value=.55;
        this.playerBus.connect(this.masterBus);
        this.windows=ctx.createBiquadFilter();this.windows.type="lowpass";
        this.windows.frequency.value=20000;this.windows.Q.value=-3;
        this.trafficBus.connect(this.windows);this.windows.connect(this.masterBus);
        this.masterBus.connect(comp);
        comp.connect(ctx.destination);
        const frames=Math.round(ctx.sampleRate*1.15);
        const buffer=ctx.createBuffer(1,frames,ctx.sampleRate);
        // TS typed-array generics differ between ArrayBuffer and
        // SharedArrayBuffer; getChannelData().set accepts an ArrayLike safely.
        buffer.getChannelData(0).set(generateAudioNoise021(frames));
        this.noise=buffer;
        this.cabin=new Cabin(ctx,this.playerBus,buffer);
        void decodeCarSounds(ctx).then(bank=>{
          if(!this.closed&&this.ctx===ctx)this.carBank=bank;
        }).catch(()=>{ /* Other effects remain available on decoder failure. */ });
        void ShoeSteps.load(ctx).then(shoes=>{
          if(!this.closed&&this.ctx===ctx)this.shoes=shoes;
        }).catch(()=>{ /* Keep procedural contacts if audio decoding fails. */ });
        this.applyVolume();
        this.motion=new MotionSounds(ctx,this.playerBus,buffer);
      }
      if(this.ctx?.state==="suspended"){
        void this.ctx.resume().then(()=>{
          if(!this.closed)this.enabled=true;
        }).catch(()=>{this.enabled=false;});
      }else this.enabled=this.ctx?.state==="running";
    }catch{
      // Sound failure must not alter locomotion, traffic or RadioController.
      this.enabled=false;
    }
  }
  setSettings(next:ProceduralVehicleSoundSettings021):void{
    this.volume=next;if(next.muted)this.stopAutomaticFire();this.applyVolume();
  }
  setPaused(value:boolean):void{this.paused=value;if(value)this.quietMotion();if(value)this.stopAutomaticFire();this.applyVolume();}
  setHidden(value:boolean):void{this.hidden=value;if(value)this.quietMotion();if(value)this.stopAutomaticFire();this.applyVolume();}
  private applyVolume():void{
    const ctx=this.ctx,bus=this.masterBus;
    if(!ctx||!bus)return;
    const audible=!this.volume.muted&&!this.paused&&!this.hidden;
    const master=bounded(this.volume.master,0,100)/100;
    const effects=bounded(this.volume.effects,0,100)/100;
    // Reserved headroom: live radio uses an independent HTMLAudioElement.
    fade(bus.gain,audible?master*effects*.42:0,ctx.currentTime,.06);
  }
  /** Character transients share the existing unlocked effects mixer. */
  updateMotion(reese:boolean,speed:number,fall:number,flight:boolean){
    if(this.isUnlocked&&!this.paused&&!this.hidden&&!this.volume.muted)
      this.motion?.update(reese,speed,fall,flight);
  }
  quietMotion(){this.motion?.quiet();}
  vehicleMotion(enter:boolean,modelId="sedan"){
    if(this.isUnlocked&&!this.paused&&!this.hidden&&!this.volume.muted){
      this.motion?.vehicle(enter,fleetTone(modelId).idle||.91);
      this.cabin?.power(enter,modelId,this.carBank);
    }
  }
  playCharacterCue(cue:CharacterCue,distanceGain=1):void{
    const ctx=this.ctx,noise=this.noise,bus=this.playerBus;
    if(!ctx||!noise||!bus||!this.isUnlocked||this.paused||this.hidden||this.volume.muted)return;
    try{
      const profile=FOOT_PROFILES[cue.surface];
      const level=profile.level*(cue.kind==="step"?.5:1)*distanceGain;
      if(cue.kind==="land")this.motion?.impact(cue.strength);
      else this.motion?.rustle(cue.strength*distanceGain);
      if(cue.kind==="step"&&this.shoes){
        this.shoes.play(ctx,bus,cue,level);
        return;
      }
      const now=ctx.currentTime,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      const duration=cue.kind==="land"?.24:cue.kind==="jump"?.13:profile.duration;
      source.buffer=noise;source.playbackRate.value=.85+cue.strength*.4+cue.side*.045;
      filter.type="lowpass";filter.frequency.value=profile.frequency*(cue.kind==="land"?.65:1);
      gain.gain.setValueAtTime(.001,now);
      gain.gain.exponentialRampToValueAtTime(Math.max(.002,level*(.6+cue.strength)*(cue.kind==="land"?1.8:1)),now+.008);
      gain.gain.exponentialRampToValueAtTime(.001,now+duration);
      source.connect(filter);filter.connect(gain);gain.connect(bus);
      source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
      source.start(now,Math.random()*.5);source.stop(now+duration+.01);
    }catch{/* Audio must never interrupt gameplay. */}
  }
  /** AOB-009: gesture-unlocked, zero-download glass-map interface cue. */
  playMapCue(kind:"open"|"close"):void{
    this.unlockFromGesture();
    const ctx=this.ctx,bus=this.playerBus;
    if(!ctx||!bus||this.paused||this.hidden||this.volume.muted)return;
    const now=ctx.currentTime;
    const oscillator=ctx.createOscillator(),gain=ctx.createGain();
    oscillator.type="sine";
    oscillator.frequency.setValueAtTime(kind==="open"?560:740,now);
    oscillator.frequency.exponentialRampToValueAtTime(kind==="open"?820:460,now+.11);
    gain.gain.setValueAtTime(.001,now);
    gain.gain.linearRampToValueAtTime(.08,now+.012);
    gain.gain.exponentialRampToValueAtTime(.001,now+.14);
    oscillator.connect(gain);gain.connect(bus);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    oscillator.start(now);oscillator.stop(now+.145);
  }
  /** AOB-009: synthesized melee and pistol cues, no network assets or impacts. */
  playCombatCue(kind:"punch"|"shoot"):void{
    this.unlockFromGesture();
    const ctx=this.ctx,bus=this.playerBus,noise=this.noise;
    if(!ctx||!bus||!noise||this.paused||this.hidden||this.volume.muted)return;
    const now=ctx.currentTime,source=ctx.createBufferSource(),filter=ctx.createBiquadFilter();
    const gain=ctx.createGain();
    source.buffer=noise;
    filter.type=kind==="shoot"?"bandpass":"lowpass";
    filter.frequency.value=kind==="shoot"?1500:460;
    filter.Q.value=kind==="shoot"?.7:.3;
    gain.gain.setValueAtTime(.001,now);
    gain.gain.linearRampToValueAtTime(kind==="shoot"?.43:.18,now+.003);
    gain.gain.exponentialRampToValueAtTime(.001,now+(kind==="shoot"?.22:.15));
    source.connect(filter);filter.connect(gain);gain.connect(bus);
    source.onended=()=>{source.disconnect();filter.disconnect();gain.disconnect();};
    source.start(now);source.stop(now+(kind==="shoot"?.23:.16));
    if(kind==="shoot"){
      const osc=ctx.createOscillator(),tone=ctx.createGain();
      osc.type="triangle";osc.frequency.setValueAtTime(180,now);
      osc.frequency.exponentialRampToValueAtTime(70,now+.13);
      tone.gain.setValueAtTime(.10,now);
      tone.gain.exponentialRampToValueAtTime(.001,now+.15);
      osc.connect(tone);tone.connect(bus);
      osc.onended=()=>{osc.disconnect();tone.disconnect();};
      osc.start(now);osc.stop(now+.16);
    }
  }
  /** Sustained automatic-fire bed. Its pulse interval is the accepted shot cadence. */
  startAutomaticFire(weapon:"m4a1"|"mpx9",cadenceMs=100):void{
    if(this.automaticFireSource)return;
    this.unlockFromGesture();
    const ctx=this.ctx,noise=this.noise,bus=this.playerBus;
    if(!ctx||!noise||!bus||this.paused||this.hidden||this.volume.muted)return;
    try{
      const interval=Math.max(.04,Math.min(.2,cadenceMs/1000));
      const frames=Math.max(1,Math.round(ctx.sampleRate*interval));
      const pulse=ctx.createBuffer(1,frames,ctx.sampleRate);
      const samples=pulse.getChannelData(0),raw=noise.getChannelData(0);
      for(let i=0;i<frames;i++){
        const t=i/frames,envelope=Math.exp(-t*18);
        samples[i]=((raw[i%raw.length]??0)*.62+Math.sin(t*Math.PI*2*92)*.12)*envelope;
      }
      const source=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain();
      this.automaticFireSource=source;this.automaticFireFilter=filter;this.automaticFireGain=gain;
      source.buffer=pulse;source.loop=true;source.loopStart=0;source.loopEnd=interval;
      filter.type="bandpass";filter.frequency.value=weapon==="m4a1"?1120:1420;filter.Q.value=.85;
      const now=ctx.currentTime;gain.gain.setValueAtTime(.001,now);
      gain.gain.linearRampToValueAtTime(weapon==="m4a1"?.24:.21,now+.025);
      source.connect(filter);filter.connect(gain);gain.connect(bus);
      source.onended=()=>{
        source.disconnect();filter.disconnect();gain.disconnect();
        if(this.automaticFireSource===source){
          this.automaticFireSource=null;this.automaticFireFilter=null;this.automaticFireGain=null;
        }
      };
      source.start(now);
    }catch{
      this.stopAutomaticFire();
    }
  }
  stopAutomaticFire():void{
    const source=this.automaticFireSource,gain=this.automaticFireGain,filter=this.automaticFireFilter;
    this.automaticFireSource=null;this.automaticFireGain=null;this.automaticFireFilter=null;
    if(!source)return;
    const ctx=this.ctx,now=ctx?.currentTime??0;
    source.onended=()=>{source.disconnect();filter?.disconnect();gain?.disconnect();};
    try{
      if(gain&&ctx){
        gain.gain.cancelScheduledValues(now);
        gain.gain.setValueAtTime(Math.max(.001,gain.gain.value),now);
        gain.gain.linearRampToValueAtTime(.001,now+.05);
        source.stop(now+.055);
      }else source.stop();
    }catch{/* audio shutdown must not interrupt gameplay */}
  }
  /** Positional vehicle horn for a genuine obstruction, rate-limited per car. */
  playHorn(id:string,x:number,y:number,z:number):boolean{
    const ctx=this.ctx,bus=this.trafficBus;
    if(!ctx||!bus||!this.isUnlocked||this.paused||this.hidden||this.volume.muted)return false;
    const now=ctx.currentTime;
    if(now-(this.lastHorn.get(id)??-100)<3.2)return false;
    this.lastHorn.set(id,now);
    const panner=ctx.createPanner(),gain=ctx.createGain();
    panner.panningModel="equalpower";panner.distanceModel="inverse";
    panner.refDistance=6;panner.maxDistance=65;panner.rolloffFactor=1.4;
    panner.positionX.value=x;panner.positionY.value=y+1;panner.positionZ.value=z;
    gain.gain.setValueAtTime(.001,now);
    gain.gain.linearRampToValueAtTime(.18,now+.025);
    gain.gain.setValueAtTime(.18,now+.19);
    gain.gain.exponentialRampToValueAtTime(.001,now+.34);
    gain.connect(panner);panner.connect(bus);
    let ended=0;
    for(const hz of [370,440]){
      const osc=ctx.createOscillator();osc.type="sawtooth";osc.frequency.value=hz;
      osc.connect(gain);osc.onended=()=>{osc.disconnect();if(++ended===2){gain.disconnect();panner.disconnect();}};
      osc.start(now);osc.stop(now+.36);
    }
    return true;
  }
  playCrash(x:number,y:number,z:number,speed:number,player:boolean):void{
    const ctx=this.ctx,bus=player?this.playerBus:this.trafficBus;
    if(!ctx||!bus||!this.carBank||!this.isUnlocked||this.paused||this.hidden||
       this.volume.muted||speed<1.8||ctx.currentTime<(player?this.nextPlayerCrash:this.nextCrash))return;
    try{
      const now=ctx.currentTime;
      const strength=bounded((speed-1.8)/7,0,1);
      const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createPanner();
      source.buffer=this.carBank;source.playbackRate.value=1.2-.32*strength;
      pan.panningModel="equalpower";pan.refDistance=7;pan.rolloffFactor=1.5;
      pan.positionX.value=x;pan.positionY.value=y+.6;pan.positionZ.value=z;
      gain.gain.value=.26+.68*strength;
      gain.gain.setTargetAtTime(0,now+.09+.43*strength,.055);
      source.connect(gain);gain.connect(pan);pan.connect(bus);
      source.onended=()=>{source.disconnect();gain.disconnect();pan.disconnect();};
      source.start(now,crashOffset);
      this.nextCrash=now+.24;
      if(player)this.nextPlayerCrash=now+.22;
    }catch{ /* A closed audio device must never interrupt the traffic step. */ }
  }
  /** Audio-LOD selection is independent of Babylon mesh LOD.
   * Call on a bounded cadence (20Hz max), not on every physics substep. */
  sync(cars:readonly VehicleAudioTelemetry021[],
      listener:VehicleAudioListener021,dtSeconds:number):void{
    const ctx=this.ctx;
    if(!ctx||!this.isUnlocked||this.closed||this.paused||this.hidden||
      !this.playerBus||!this.trafficBus||!this.noise||!this.carBank)return;
    const dt=bounded(dtSeconds,.005,.2);
    const now=ctx.currentTime;
    const ear=ctx.listener;
    ear.positionX.setTargetAtTime(listener.x,now,.06);
    ear.positionY.setTargetAtTime(listener.y,now,.06);
    ear.positionZ.setTargetAtTime(listener.z,now,.06);
    const fx=listener.forwardX,fy=listener.forwardY,fz=listener.forwardZ;
    ear.forwardX.setTargetAtTime(fx,now,.06);
    ear.forwardY.setTargetAtTime(fy,now,.06);
    ear.forwardZ.setTargetAtTime(fz,now,.06);
    ear.upX.setTargetAtTime(0,now,.06);
    ear.upY.setTargetAtTime(1,now,.06);
    ear.upZ.setTargetAtTime(0,now,.06);
    this.selectionElapsed+=dt;
    const player=cars.find(c=>c.isPlayer);
    const playerId=player?.id??null;
    this.cabin?.update(player,dt);
    if(this.occupant!==playerId){
      this.occupant=playerId;
      if(this.windows)fade(this.windows.frequency,player?fleetTone(player.modelId).cabin*.78:20000,now,.13);
      fade(this.trafficBus.gain,player?.29:.55,now,.12);
    }
    if(this.selectionElapsed>.14||
       (playerId&&!this.selections.includes(playerId))){
      this.selectionElapsed=0;
      this.selections=selectAudibleVehicles021(cars,listener,playerId,this.budget);
      const selected=new Set(this.selections);
      for(const [id,v] of this.voices){
        if(!selected.has(id)){v.stop();this.voices.delete(id);}
      }
    }
    const index=new Map(cars.map(c=>[c.id,c]));
    for(const id of this.selections){
      const data=index.get(id);
      if(!data)continue;
      let voice=this.voices.get(id);
      if(!voice){
        voice=new ProceduralVoice021(id,ctx,this.playerBus,this.trafficBus,this.noise,this.carBank,data.modelId);
        this.voices.set(id,voice);
      }
      voice.update(data,dt);
    }
  }
  dispose():void{
    if(this.closed)return;this.stopAutomaticFire();this.closed=true;
    for(const voice of this.voices.values())voice.stop();
    this.voices.clear();this.selections=[];this.lastHorn.clear();
    this.cabin?.dispose();this.cabin=undefined;this.windows?.disconnect();this.windows=undefined;
    this.playerBus?.disconnect();
    this.trafficBus?.disconnect();
    this.masterBus?.disconnect();
    this.motion?.dispose();
    if(this.ctx){void this.ctx.close().catch(()=>{});}
    this.motion=null;this.ctx=null;this.noise=null;this.shoes=null;this.carBank=null;this.playerBus=null;
    this.trafficBus=null;this.masterBus=null;this.enabled=false;
  }
}
