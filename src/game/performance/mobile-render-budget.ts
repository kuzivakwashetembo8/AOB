/** Non-blocking WebGL2 backpressure. Never wait on the main thread or submit
 * another frame while the previous GPU command stream is outstanding. */
type FenceContext=Pick<WebGL2RenderingContext, "fenceSync"|"clientWaitSync"|"deleteSync"|"flush"|"isContextLost"> &
 Record<"SYNC_GPU_COMMANDS_COMPLETE"|"ALREADY_SIGNALED"|"CONDITION_SATISFIED"|"TIMEOUT_EXPIRED"|"WAIT_FAILED",number>;
export class MobileGpuGate {
  private pending:WebGLSync|null=null;
  private disabled=false;
  skipped=0;
  constructor(private readonly gl:FenceContext){}
  canRender():boolean{
    if(this.disabled)return true;
    if(this.gl.isContextLost()){this.reset();return false;}
    if(!this.pending)return true;
    try{
      const result=this.gl.clientWaitSync(this.pending,0,0);
      if(result===this.gl.TIMEOUT_EXPIRED){this.skipped++;return false;}
      this.reset();
      if(result===this.gl.WAIT_FAILED)this.disabled=true;
      return true;
    }catch{this.reset();this.disabled=true;return true;}
  }
  submitted(){
    if(this.disabled||this.gl.isContextLost())return;
    try{
      this.pending=this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      if(this.pending)this.gl.flush();else this.disabled=true;
    }catch{this.reset();this.disabled=true;}
  }
  reset(){
    if(this.pending){try{this.gl.deleteSync(this.pending);}catch{/* lost context */}}
    this.pending=null;
  }
  get enabled(){return !this.disabled;}
}

/** Bounded adaptive scale: start at one CSS pixel or less and reduce fill
 * pressure when frame intervals repeatedly miss a mobile 30 FPS floor.
 * A deliberate quality-recovery delay avoids GPU reallocations during swipes. */
export class MobileResolutionBudget {
  private factor:number;
  private last:number|null=null;
  private ema=0;
  private slow=0;
  private fast=0;
  private lastChange=-Infinity;
  constructor(private readonly minFactor=1,private readonly maxFactor=2.25,initialFactor=1){
    this.factor=Math.min(maxFactor,Math.max(minFactor,initialFactor));
  }
  get multiplier(){return this.factor;}
  resetTiming(){this.last=null;this.ema=0;this.slow=this.fast=0;}
  observe(now:number):boolean{
    if(!Number.isFinite(now))return false;
    if(this.last===null){this.last=now;return false;}
    const dt=now-this.last;this.last=now;
    if(dt<=0)return false;
    this.ema=this.ema?this.ema*.82+Math.min(dt,250)*.18:Math.min(dt,250);
    if(this.ema>45){this.slow+=Math.min(dt,250);this.fast=0;}
    else if(this.ema<26){this.fast+=Math.min(dt,250);this.slow=0;}
    else this.slow=this.fast=0;
    let next=this.factor;
    if(this.slow>=600&&now-this.lastChange>=1200)next=Math.min(this.maxFactor,this.factor*1.25);
    else if(this.fast>=4000&&now-this.lastChange>=4000)next=Math.max(this.minFactor,this.factor/1.15);
    if(next===this.factor)return false;
    this.factor=next;this.lastChange=now;this.slow=this.fast=0;return true;
  }
}
