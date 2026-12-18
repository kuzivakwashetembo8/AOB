/** AOB performance observability v1 — preview only, best-effort, bounded.
 * The legacy anon JWT is a deliberately public project identifier. It has NO
 * direct table or RPC rights. Secrets remain within the Supabase Edge Function.
 */
import type {AuditRow,AuditSnapshot,RealLoadingLedger} from "@/lib/real-loading-ledger";
import {DETAIL_RUNTIME_NUM,DETAIL_RUNTIME_TEXT} from "./performance-baseline-schema";
import {startupSummary} from "./performance-startup-summary";
declare const __GTD_RELEASE_ID__:string;
declare const __GTD_RELEASE_ENV__:string;
const ENDPOINT="https://nwzuklwijuserreyenyw.supabase.co/functions/v1/aob-performance-ingest";
const PUBLIC_ANON_KEY="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im53enVrbHdpanVzZXJyZXllbnl3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMjM3MDEsImV4cCI6MjExMjg5OTcwMX0.5PgHLWaP5ZV2eF5-HdZ-NiGfTMYZ9_fwNhz1wxF3DAc";
const MAX_SAMPLES=180,MAX_ERRORS=64,BATCH=60;
type Metric=number|string|boolean|null;
export type RuntimeMetrics=Record<string,Metric>;
type Operation={ordinal:number;operation_id:string;label:string;kind:AuditRow["kind"];state:AuditRow["state"];started_ms:number;ended_ms:number|null;duration_ms:number;bytes:number|null;transfer_bytes:number|null;cache_evidence:string|null};
type RuntimeRow={sample_no:number;elapsed_ms:number;metrics:RuntimeMetrics};
type ErrorRow={error_no:number;elapsed_ms:number;code:"startup-operation-failed"|"runtime-error"|"unhandled-rejection"};
type Outcome="loading"|"playable"|"failed"|"aborted";
const finite=(n:unknown)=>typeof n==="number"&&Number.isFinite(n)&&n>=0?n:null;
const clean=(s:string,max:number)=>s.replace(/[\x00-\x1f\x7f]/g," ").slice(0,max);
export function performanceTelemetryEnabled(search:string,environment:string):boolean{
 return environment==="preview"&&new URLSearchParams(search).get("performanceTelemetry")!=="0";
}
/** Diagnostic mode is preview-only and defaults to normal rendering. */
export function trafficVisualCohort(search:string,environment:string=__GTD_RELEASE_ENV__):"on"|"off"{
 return environment==="preview"&&new URLSearchParams(search).get("trafficVisuals")==="off"?"off":"on";
}
/** Only explicit preview cohorts use the experimental Vercel transport. */
export function trafficABEnabled(search:string,environment:string):boolean{
 const value=new URLSearchParams(search).get("trafficVisuals");
 return performanceTelemetryEnabled(search,environment)&&(value==="on"||value==="off");
}
/** Preview treatment is independent of the telemetry off-switch. */
export function performanceExperiment(search:string,environment:string=__GTD_RELEASE_ENV__):"baseline"|"p1"|"p2"|null{
 const value=new URLSearchParams(search).get("perfCase");
 return environment==="preview"&&(value==="baseline"||value==="p1"||value==="p2")?value:null;
}
export function performanceBaselineEnabled(search:string,environment:string):boolean{
 return performanceTelemetryEnabled(search,environment)&&performanceExperiment(search,environment)==="baseline";
}
export function legacyRuntimeMetrics(metrics:RuntimeMetrics):RuntimeMetrics{
 const legacy={...metrics};
 for(const key of [...DETAIL_RUNTIME_NUM,...Object.keys(DETAIL_RUNTIME_TEXT)])delete legacy[key];
 delete legacy["traffic_render_candidates"];
 delete legacy["main_thread_long_task_count"];
 delete legacy["main_thread_long_task_ms"];
 return legacy;
}
export function collectOperation(row:AuditRow,ordinal:number):Operation|null{
 if(ordinal<0||ordinal>=1800)return null;
 // Do not upload third-party URLs, navigations, secret-bearing query strings
 // or arbitrary diagnostics text. Only the existing game asset namespaces.
 if(row.kind==="resource"&&!/^\/(assets|GLBs|offline001|textures|icons|audio|fonts)\//.test(row.label))return null;
 const label=clean((row.label.startsWith("North Heights WALK physics ready")?"North Heights WALK physics ready":row.label).split("?")[0]??"",180);
 if(!label)return null;
 return {ordinal,operation_id:clean(row.id.split("?")[0]??"",240),label,kind:row.kind,state:row.state,
  started_ms:row.startedMs,ended_ms:row.endedMs,duration_ms:row.durationMs,bytes:row.bytes,
  transfer_bytes:row.transferBytes,cache_evidence:row.kind==="resource"?row.cacheEvidence??"unknown":null};
}
function metadata():Record<string,Metric>{
 const nav=navigator as Navigator&{deviceMemory?:number;connection?:{effectiveType?:string}};
 const ua=nav.userAgent,cohort=new URLSearchParams(location.search).get("cacheCohort");
 const network=nav.connection?.effectiveType??"unknown";
 const type=(performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming|undefined)?.type;
 return {route:"north-heights-preview",browser_family:/Edg\//.test(ua)?"edge":/Firefox\//.test(ua)?"firefox":/Chrome\//.test(ua)?"chrome":/Safari\//.test(ua)?"safari":"other",
  device_class:/Mobi|Android|iPhone|iPad/i.test(ua)?"mobile":"desktop",
  cpu_threads:finite(nav.hardwareConcurrency),device_memory_gib:finite(nav.deviceMemory),
  viewport_width:finite(innerWidth),viewport_height:finite(innerHeight),device_pixel_ratio:finite(devicePixelRatio),
  network_class:["slow-2g","2g","3g","4g"].includes(network)?network:"unknown",
  cache_cohort:cohort==="cold"?"cold-declared":cohort==="warm"?"warm-declared":"unknown",
  navigation_type:type??"unknown"};
}
export class PerformanceTelemetry{
 private readonly meta=metadata();
 readonly experiment=performanceExperiment(location.search,__GTD_RELEASE_ENV__);
 readonly detailedEnabled=this.experiment!==null;
 private readonly abEnabled=this.detailedEnabled||trafficABEnabled(location.search,__GTD_RELEASE_ENV__);
 private readonly abCohort=trafficVisualCohort(location.search);
 private playableAt=0;private abPending=false;
 private terminalAt:number|null=null;private startupSent=false;
 private readonly ack=new Map<number,string>();
 private readonly samples:RuntimeRow[]=[];
 private readonly errors:ErrorRow[]=[];
 private sampleNo=0;private runtimeErrorNo=0;private readonly failureRecorded=new Set<number>();
 private busy=false;private ended=false;private final:AuditSnapshot|null=null;
 private outcome:Outcome="loading";private lastSentOutcome:Outcome|null=null;private failedDelivery=false;
 private readonly timer:number;
 private lastLongTasks:ReturnType<RealLoadingLedger["getLongTaskTotals"]>=null;
 get runtimeEnabled():boolean{return !this.failedDelivery&&!this.ended;}
 constructor(private readonly ledger:RealLoadingLedger,private readonly metrics:()=>RuntimeMetrics|null,private readonly stopMetrics:()=>void){
  this.timer=window.setInterval(()=>{this.captureRuntime();void this.flush();},15000);
  window.addEventListener("pagehide",this.pagehide);
  window.addEventListener("error",this.onError);
  window.addEventListener("unhandledrejection",this.onRejection);
 }
 private recordError(code:ErrorRow["code"]):void{
  if(this.abEnabled||this.runtimeErrorNo>=MAX_ERRORS)return;
  this.errors.push({error_no:1800+this.runtimeErrorNo++,elapsed_ms:Math.round(performance.now()),code});
 }
 private onError=()=>this.recordError("runtime-error");
 private onRejection=()=>this.recordError("unhandled-rejection");
 private pagehide=()=>{this.captureRuntime();this.abortStartup();void this.flush(true);};
 finishStartup(outcome:"playable"|"failed"):void{
  if(this.outcome!=="loading")return;
  this.outcome=outcome;
  if(this.abEnabled){this.playableAt=performance.now();this.lastLongTasks=this.ledger.getLongTaskTotals();
   if(this.detailedEnabled){this.terminalAt=this.playableAt;window.setTimeout(()=>this.sendStartup(),0);}return;}
  // Defer the snapshot to allow buffered resource observer callbacks and avoid
  // serialising the startup ledger inside the first playable render callback.
  window.setTimeout(()=>{if(this.ended)return;this.final=this.ledger.snapshot();void this.flush();},0);
 }
 private abortStartup():void{
  if(this.outcome==="loading"){this.outcome="aborted";this.terminalAt=performance.now();}
  this.sendStartup();
 }
 private sendStartup():void{
  if(!this.detailedEnabled||this.startupSent||this.terminalAt===null)return;
  this.startupSent=true;
  try{
   const snapshot=this.ledger.snapshot(),longTasks=this.ledger.getLongTaskTotals(),elapsed_ms=Math.round(this.terminalAt);
   void this.postExperiment({record_type:"startup_v2",experiment:this.experiment,
    session_id:this.ledger.sessionId,build_id:__GTD_RELEASE_ID__,traffic_visuals:this.abCohort,
    metadata:this.meta,outcome:this.outcome,elapsed_ms,
    first_playable_ms:this.outcome==="playable"?elapsed_ms:null,snapshot_elapsed_ms:Math.round(performance.now()),
    long_task_ms:longTasks?.ms??null,long_task_count:longTasks?.count??null,
    ...startupSummary(snapshot,this.terminalAt)});
  }catch{/* diagnostic errors cannot interrupt play */}
 }
 private captureRuntime():void{
  if(this.outcome!=="playable"||document.hidden||this.sampleNo>=MAX_SAMPLES)return;
  try{const metrics=this.metrics();if(!metrics)return;
   const elapsed_ms=Math.round(performance.now()),sample_no=this.sampleNo++;
   if(this.abEnabled){
    const longTasks=this.ledger.getLongTaskTotals(),before=this.lastLongTasks;
    metrics["main_thread_long_task_count"]=longTasks&&before?Math.max(0,longTasks.count-before.count):null;
    metrics["main_thread_long_task_ms"]=longTasks&&before?Math.max(0,longTasks.ms-before.ms):null;
    this.lastLongTasks=longTasks;
    void this.sendExperiment({sample_no,elapsed_ms,metrics});
   }else this.samples.push({sample_no,elapsed_ms,metrics:legacyRuntimeMetrics(metrics)});
   if(this.sampleNo>=MAX_SAMPLES){this.stopMetrics();if(this.abEnabled)window.clearInterval(this.timer);}
  }catch{/* diagnostic errors cannot interrupt play */}
 }
 private async sendExperiment(sample:RuntimeRow):Promise<void>{
  // No retry queue or cross-origin delivery. Missing samples remain missing.
  if(this.abPending)return;
  this.abPending=true;
  try{await this.postExperiment({session_id:this.ledger.sessionId,build_id:__GTD_RELEASE_ID__,
    traffic_visuals:this.abCohort,playable_elapsed_ms:Math.max(0,Math.round(sample.elapsed_ms-this.playableAt)),
    metadata:this.meta,...sample,...(this.detailedEnabled?{record_type:"runtime_v2",experiment:this.experiment}:{})});}
  finally{this.abPending=false;}
 }
 private async postExperiment(payload:object):Promise<void>{
  const controller=new AbortController(),timeout=window.setTimeout(()=>controller.abort(),8000);
  try{
   const body=JSON.stringify(payload);
   const r=await fetch("/api/performance-ab",{method:"POST",headers:{"Content-Type":"application/json"},
    credentials:"same-origin",cache:"no-store",body,signal:controller.signal,keepalive:true});
   if(!r.ok)console.warn("[AOB-PERF-AB] telemetry rejected",r.status);
  }catch{/* best effort; never interrupt gameplay */}
  finally{window.clearTimeout(timeout);}
 }
 async flush(beacon=false):Promise<void>{
  if(this.abEnabled)return;
  if(this.busy||this.failedDelivery||this.ended&& !beacon)return;
  this.busy=true;
  try{
   const snapshot=this.final??this.ledger.snapshot();
   const pending:Operation[]=[];
   for(const [ordinal,row] of snapshot.rows.entries()){
    const op=collectOperation(row,ordinal);if(!op)continue;
    if(op.state==="failed"&&!this.failureRecorded.has(ordinal)){
     this.failureRecorded.add(ordinal);this.errors.push({error_no:ordinal,elapsed_ms:Math.round(op.ended_ms??op.started_ms),code:"startup-operation-failed"});
    }
    if(this.ack.get(ordinal)!==op.state)pending.push(op);
   }
   // No recurring traffic after the bounded runtime window, except pending
   // unsent data. While booting, send progress even with no newly finished rows.
   if(this.outcome!=="loading"&&!pending.length&&!this.samples.length&&!this.errors.length&&this.lastSentOutcome===this.outcome){
    if(this.sampleNo>=MAX_SAMPLES)window.clearInterval(this.timer);return;
   }
   for(let i=0;i<Math.max(1,Math.ceil(pending.length/BATCH));i++){
    const operations=pending.slice(i*BATCH,(i+1)*BATCH);
    const samples=this.samples.slice(0,20),errors=this.errors.slice(0,64);
    const outcome=this.outcome;
    const body=JSON.stringify({session_id:this.ledger.sessionId,build_id:__GTD_RELEASE_ID__,environment:"preview",
     elapsed_ms:Math.round(snapshot.elapsedMs),outcome,metadata:this.meta,operations,samples,errors});
    const controller=new AbortController();const timeout=window.setTimeout(()=>controller.abort(),8000);
    let r:Response;
    try{r=await fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+PUBLIC_ANON_KEY,apikey:PUBLIC_ANON_KEY},
     credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store",body,signal:controller.signal,keepalive:beacon});}
    finally{window.clearTimeout(timeout);}
    if(!r.ok){
     // Never hammer a rejected endpoint or quota. Transient network/5xx
     // failures are retried only on the next scheduled flush.
     if(r.status>=400&&r.status<500){this.failedDelivery=true;this.stopMetrics();}
     console.warn("[AOB-PERF] telemetry rejected",r.status);return;
    }
    this.lastSentOutcome=outcome;
    for(const row of operations)this.ack.set(row.ordinal,row.state);
    this.samples.splice(0,samples.length);this.errors.splice(0,errors.length);
    if(beacon)break; // Browser shutdown delivery is best effort.
   }
  }catch{/* Retain the bounded in-memory queue; never disturb gameplay. */}
  finally{this.busy=false;}
 }
 stop():void{
  if(this.ended)return;
  this.captureRuntime();this.abortStartup();
  void this.flush(true);this.ended=true;this.stopMetrics();
  window.clearInterval(this.timer);window.removeEventListener("pagehide",this.pagehide);
  window.removeEventListener("error",this.onError);window.removeEventListener("unhandledrejection",this.onRejection);
 }
}
export function startPerformanceTelemetry(ledger:RealLoadingLedger,metrics:()=>RuntimeMetrics|null,stopMetrics:()=>void):PerformanceTelemetry|null{
 if(typeof window==="undefined"||typeof __GTD_RELEASE_ID__!=="string"||!(/^[a-f0-9]{40}$/.test(__GTD_RELEASE_ID__))||
 !performanceTelemetryEnabled(location.search,__GTD_RELEASE_ENV__)||!(/^[a-f0-9-]{36}$/i.test(ledger.sessionId)))return null;
 try{return new PerformanceTelemetry(ledger,metrics,stopMetrics);}catch{return null;}
}
