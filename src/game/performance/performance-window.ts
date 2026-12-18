/** Bounded render-loop observations; no React state, network or GPU timers. */
export type PhysicsStepCause="player"|"traffic"|"pedestrian"|"other";
export type ProfilePhase="traffic_sim"|"pedestrian_sim"|"walk_update"|"traffic_view"|"pedestrian_view"|"vegetation"|"atmosphere";
type SimulationKind="traffic"|"pedestrian"|"walk";
const stepCauses=["player","traffic","pedestrian","other"] as const;
const phases=["traffic_sim","pedestrian_sim","walk_update","traffic_view","pedestrian_view","vegetation","atmosphere"] as const;
export class PerformanceWindow{
 constructor(private readonly detailed=false){}
 private readonly detail:Record<string,number>={};
 private add(key:string,value:number){this.detail[key]=(this.detail[key]??0)+value;}
 phase(kind:ProfilePhase,ms:number):void{if(this.detailed)this.add(kind+"_ms",ms);}
 ticks(kind:SimulationKind,count:number):void{if(this.detailed)this.add(kind+"_ticks",count);}
 playerQuery(ms:number):void{if(this.detailed){this.add("physics_player_query_ms",ms);this.add("physics_player_queries",1);}}
 private readonly intervals=new Float64Array(1800);
 private head=0;private count=0;private previous:number|null=null;
 private renderTotal=0;private frames=0;private physicsTotal=0;private steps=0;private moving=0;
 private overhead=0;
 pause():void{if(this.detailed&&this.previous!==null)this.add("window_gaps",1);this.previous=null;}
 physicsStep(ms:number,cause:PhysicsStepCause="other"):void{this.physicsTotal+=ms;this.steps++;if(this.detailed){this.add("physics_"+cause+"_steps",1);this.add("physics_"+cause+"_step_ms",ms);}}
 record(at:number,renderMs:number,moving:boolean):void{
  const t=performance.now();
  if(this.previous!==null){
   const delta=at-this.previous;
   if(Number.isFinite(delta)&&delta>0){
    if(this.detailed&&this.count===this.intervals.length)this.add("interval_dropped",1);
    this.intervals[this.head]=delta;
    this.head=(this.head+1)%this.intervals.length;this.count=Math.min(this.count+1,this.intervals.length);}
  }
  this.previous=at;this.frames++;this.renderTotal+=renderMs;if(moving)this.moving++;
  this.overhead+=performance.now()-t;
 }
 take():Record<string,number|string|null>|null{
  if(!this.frames)return null;
  const start=performance.now();
  const sorted=Array.from(this.intervals.subarray(0,this.count)).sort((a,b)=>a-b);
  const sum=sorted.reduce((a,b)=>a+b,0),q=(p:number)=>sorted.length?sorted[Math.ceil(sorted.length*p)-1]!:null;
  const data:Record<string,number|string|null>={frames:this.frames,interval_samples:sorted.length,fps:sum>0?1000*sorted.length/sum:null,
   frame_p50_ms:q(.5),frame_p95_ms:q(.95),frame_p99_ms:q(.99),frame_max_ms:sorted.at(-1)??null,
   over_50ms:sorted.filter(n=>n>50).length,render_mean_ms:this.renderTotal/this.frames,
   physics_steps:this.steps,physics_mean_step_ms:this.steps?this.physicsTotal/this.steps:null,
   motion:this.moving===0?"stationary":this.moving===this.frames?"moving":"mixed",
   observer_cpu_ms:this.overhead+performance.now()-start};
  if(this.detailed){
   for(const cause of stepCauses){
    for(const suffix of ["_steps","_step_ms"])data["physics_"+cause+suffix]=this.detail["physics_"+cause+suffix]??0;
   }
   for(const phase of phases)data[phase+"_ms"]=this.detail[phase+"_ms"]??0;
   for(const kind of ["traffic","pedestrian","walk"])data[kind+"_ticks"]=this.detail[kind+"_ticks"]??0;
   for(const key of ["physics_player_query_ms","physics_player_queries","window_gaps","interval_dropped"])data[key]=this.detail[key]??0;
   data["over_1000ms"]=sorted.filter(n=>n>1000).length;
   data["interval_sum_ms"]=sum;
   for(const key of Object.keys(this.detail))delete this.detail[key];
  }
  this.head=0;this.count=0;this.frames=0;this.renderTotal=0;this.physicsTotal=0;this.steps=0;this.moving=0;this.overhead=0;
  return data;
 }
}
