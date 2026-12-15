/** Bounded render-loop observations; no React state, network or GPU timers. */
export class PerformanceWindow{
 private readonly intervals=new Float64Array(1800);
 private head=0;private count=0;private previous:number|null=null;
 private renderTotal=0;private frames=0;private physicsTotal=0;private steps=0;private moving=0;
 private overhead=0;
 pause():void{this.previous=null;}
 physicsStep(ms:number):void{this.physicsTotal+=ms;this.steps++;}
 record(at:number,renderMs:number,moving:boolean):void{
  const t=performance.now();
  if(this.previous!==null){
   const delta=at-this.previous;
   if(Number.isFinite(delta)&&delta>0){this.intervals[this.head]=delta;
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
  const data={frames:this.frames,interval_samples:sorted.length,fps:sum>0?1000*sorted.length/sum:null,
   frame_p50_ms:q(.5),frame_p95_ms:q(.95),frame_p99_ms:q(.99),frame_max_ms:sorted.at(-1)??null,
   over_50ms:sorted.filter(n=>n>50).length,render_mean_ms:this.renderTotal/this.frames,
   physics_steps:this.steps,physics_mean_step_ms:this.steps?this.physicsTotal/this.steps:null,
   motion:this.moving===0?"stationary":this.moving===this.frames?"moving":"mixed",
   observer_cpu_ms:this.overhead+performance.now()-start};
  this.head=0;this.count=0;this.frames=0;this.renderTotal=0;this.physicsTotal=0;this.steps=0;this.moving=0;this.overhead=0;
  return data;
 }
}
