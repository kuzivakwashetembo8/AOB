/** WORLD-OPT-001 browser adapter. Opt-in by ?worldPerf=1; no implicit global listeners. */
import {createWorldOpt001Collector,worldOpt001Summarize,type WorldOpt001Snapshot} from "./world-opt-001-collector";
export interface WorldOpt001BrowserSession{
  snapshot():WorldOpt001Snapshot;
  exportJson():string;
  /** Use actual completed game renders rather than display RAF callbacks. */
  renderedFrame(atMs:number,lookLatencyMs:number|null):void;
  pause():void;
  stop():void;
}
export function worldOpt001Enabled(search:string):boolean{
  return new URLSearchParams(search).get("worldPerf")==="1";
}
export function startWorldOpt001BrowserSession(options:{
  search:string;scenario?:string;metrics?:()=>Record<string,number|null>;
  onSnapshot?:(value:WorldOpt001Snapshot)=>void;
  actualRenderFrames?:boolean;
  windowObject?:Pick<Window,"requestAnimationFrame"|"cancelAnimationFrame"|"setInterval"|"clearInterval">;
  documentObject?:Pick<Document,"hidden"|"addEventListener"|"removeEventListener">;
}):WorldOpt001BrowserSession|null{
  if(!worldOpt001Enabled(options.search)||typeof window==="undefined")return null;
  const w=options.windowObject??window;
  const d=options.documentObject??document;
  const collector=createWorldOpt001Collector({
    ...(options.scenario===undefined?{}:{scenario:options.scenario}),
    includeLongIntervals:options.actualRenderFrames===true,
    deviceClass:typeof navigator!=="undefined"&&/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)?"mobile":"desktop"
  });
  // Bounded touch-to-render-submit samples; this is not photon/display latency.
  const lookSamples:{atMs:number;intervalMs:number}[]=new Array(3600);
  let lookCount=0,lookHead=0;
  if(options.actualRenderFrames)collector.note("Intervals between completed playable game renders; loading, paused and hidden time excluded; foreground intervals >1s retained. Touch latency ends at scene render submission, not display.");
  let active=true,frameId=0;
  const visibility=()=>{if(d.hidden)collector.pause();};
  const frame=(time:number)=>{
    if(!active)return;
    if(d.hidden)collector.pause();else collector.addFrame(time);
    frameId=w.requestAnimationFrame(frame);
  };
  const snapshot=()=>{
    try{
      const values=options.metrics?.()??{};
      for(const [name,value] of Object.entries(values))collector.metric(name,value);
      if(options.actualRenderFrames){
        const look=worldOpt001Summarize(lookSamples.slice(0,lookCount));
        collector.metric("touch.render.samples",look.count);
        collector.metric("touch.render.p50Ms",look.medianMs);
        collector.metric("touch.render.p95Ms",look.p95Ms);
        collector.metric("touch.render.maxMs",look.maxMs);
        collector.metric("game.actualRenderFrames",1);
      }
    }catch(error){collector.note("Metric adapter failed: "+String(error));}
    return collector.snapshot();
  };
  d.addEventListener("visibilitychange",visibility);
  if(!options.actualRenderFrames)frameId=w.requestAnimationFrame(frame);
  // No periodic sorting / React state updates unless a live display requests it.
  const timer=options.onSnapshot?w.setInterval(()=>{
    if(active&&!d.hidden)options.onSnapshot?.(snapshot());
  },1000):null;
  return {
    snapshot,
    exportJson:()=>JSON.stringify(snapshot(),null,2),
    renderedFrame(atMs,lookLatencyMs){
      if(!active||!options.actualRenderFrames||d.hidden)return;
      collector.addFrame(atMs);
      if(lookLatencyMs!==null&&Number.isFinite(lookLatencyMs)&&lookLatencyMs>=0){
        lookSamples[lookHead]={atMs,intervalMs:lookLatencyMs};
        lookHead=(lookHead+1)%lookSamples.length;
        lookCount=Math.min(lookSamples.length,lookCount+1);
      }
    },
    pause:()=>collector.pause(),
    stop(){
      if(!active)return;
      active=false;if(!options.actualRenderFrames)w.cancelAnimationFrame(frameId);
      if(timer!==null)w.clearInterval(timer);
      d.removeEventListener("visibilitychange",visibility);
    }
  };
}
