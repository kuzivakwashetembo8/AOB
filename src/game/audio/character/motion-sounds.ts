import url from "./motion.wav?inline";

const takes = {
  breath:[0,1.5], pant:[1.5,1.5], fabric:[3,.38], latch:[3.38,.48],
  door:[3.86,.72], seat:[4.58,.56],
} as const;

export class MotionSounds {
  private bank?:AudioBuffer;
  private breathAt=0;
  private exertion=0;
  private nextUpdate=0;
  private flying=false;
  private wind:GainNode;
  private thrust:GainNode;
  private turbine:OscillatorNode;
  private air:AudioBufferSourceNode;

  constructor(private ctx:AudioContext,private bus:AudioNode,noise:AudioBuffer){
    const raw=atob(url.slice(url.indexOf(",")+1));
    void ctx.decodeAudioData(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)
      .then(buffer=>{this.bank=buffer;}).catch(()=>{});
    this.wind=ctx.createGain();this.wind.gain.value=0;
    this.thrust=ctx.createGain();this.thrust.gain.value=0;
    const low=ctx.createBiquadFilter();
    low.type="lowpass";low.frequency.value=1500;
    this.air=ctx.createBufferSource();this.air.buffer=noise;this.air.loop=true;
    this.air.connect(low);low.connect(this.wind);this.wind.connect(bus);this.air.start();
    this.turbine=ctx.createOscillator();this.turbine.type="triangle";
    this.turbine.frequency.value=82;
    this.turbine.connect(this.thrust);this.thrust.connect(bus);this.turbine.start();
  }

  private play(name:keyof typeof takes,gain:number,rate=1,delay=0){
    if(!this.bank)return;
    const [offset,duration]=takes[name];
    const source=this.ctx.createBufferSource(),level=this.ctx.createGain();
    source.buffer=this.bank;source.playbackRate.value=rate;
    level.gain.value=gain;
    source.connect(level);level.connect(this.bus);
    source.onended=()=>{source.disconnect();level.disconnect();};
    source.start(this.ctx.currentTime+delay,offset,duration);
  }

  rustle(strength:number){
    this.play("fabric",.012*strength,.91+Math.random()*.2);
  }

  vehicle(enter:boolean,pitch=1){
    this.play("latch",.19,pitch*(enter?1:.94));
    this.play("fabric",.07,.75*pitch,.09);
    this.play("seat",.14,enter?.83:1.1,.23);
    this.play("door",.38,pitch*(enter?.92:1),.83);
  }

  impact(strength:number){
    this.rustle(2);
    if(strength>.32)this.sweep(142,48,.21,.18*strength);
  }

  private sweep(from:number,to:number,duration:number,volume:number){
    const ctx=this.ctx,now=ctx.currentTime;
    const osc=ctx.createOscillator(),amp=ctx.createGain();
    osc.type="triangle";
    osc.frequency.setValueAtTime(from,now);
    osc.frequency.exponentialRampToValueAtTime(to,now+duration);
    amp.gain.setValueAtTime(.0001,now);
    amp.gain.linearRampToValueAtTime(volume,now+.023);
    amp.gain.exponentialRampToValueAtTime(.0001,now+duration);
    osc.connect(amp);amp.connect(this.bus);
    osc.onended=()=>{osc.disconnect();amp.disconnect();};
    osc.start(now);osc.stop(now+duration);
  }

  update(reese:boolean,speed:number,fall:number,flight:boolean){
    const now=this.ctx.currentTime;
    if(this.flying!==flight){
      this.flying=flight;
      this.sweep(flight?56:310,flight?390:48,.55,.065);
      this.wind.gain.setTargetAtTime(.16,now,.03);
      this.nextUpdate=now+.12;
    }
    if(now<this.nextUpdate)return;
    this.nextUpdate=now+.08;
    const boost=Math.min(1,speed/18);
    const air=flight?.035+.16*boost:Math.min(.22,Math.max(0,fall-4)*.013);
    this.wind.gain.setTargetAtTime(air,now,.10);
    this.thrust.gain.setTargetAtTime(flight?.022+.031*boost:0,now,.10);
    this.turbine.frequency.setTargetAtTime(81+boost*86,now,.13);
    this.exertion=reese?Math.max(0,Math.min(1,this.exertion+(speed>5?.048:-.015))):0;
    if(reese&&now>=this.breathAt&&this.bank){
      const tired=this.exertion>.22;
      this.play(tired?"pant":"breath",.0023+.0054*this.exertion,tired?1.05:.82);
      this.breathAt=now+(tired?2.4-.86*this.exertion:3.5);
    }
  }

  quiet(){
    this.flying=false;this.nextUpdate=0;this.exertion=0;
    for(const node of [this.wind,this.thrust]){
      node.gain.cancelScheduledValues(this.ctx.currentTime);
      node.gain.setTargetAtTime(0,this.ctx.currentTime,.04);
    }
  }

  dispose(){
    this.air.stop();this.turbine.stop();
    this.wind.disconnect();this.thrust.disconnect();
  }
}
