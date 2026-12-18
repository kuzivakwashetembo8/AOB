/** Temporary preview-only traffic A/B log sink. These observations are anonymous
 * and untrusted; no storage service, credentials, arbitrary text or CORS.
 */
import {DETAIL_RUNTIME_NUM,DETAIL_RUNTIME_TEXT,isStartupStageId,STARTUP_RESOURCE_KEYS,STARTUP_RECORD_MAX} from "@/game/performance/performance-baseline-schema";
const MAX_BYTES=8192;
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const num=(v:unknown,max=86400000)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max;
const integer=(v:unknown,max:number)=>num(v,max)&&Number.isInteger(v);
const nullable=(v:unknown,max:number)=>v===null||num(v,max);
const one=(v:unknown,allowed:readonly string[])=>typeof v==="string"&&allowed.includes(v);
const shape=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).every(k=>keys.includes(k));
const METADATA_NUM=["cpu_threads","device_memory_gib","viewport_width","viewport_height","device_pixel_ratio"];
const METADATA_STR:Record<string,string[]>={browser_family:["chrome","edge","firefox","safari","other"],device_class:["mobile","desktop"],network_class:["slow-2g","2g","3g","4g","unknown"],cache_cohort:["cold-declared","warm-declared","unknown"],navigation_type:["navigate","reload","back_forward","prerender","unknown"],route:["north-heights-preview"]};
const RUNTIME_NUM=["frames","interval_samples","fps","frame_p50_ms","frame_p95_ms","frame_p99_ms","frame_max_ms","over_50ms","render_mean_ms","physics_steps","physics_mean_step_ms","draw_calls","active_meshes","active_indices","scene_meshes","materials","textures","rigid_bodies","colliders","traffic_population","traffic_visible","pedestrian_population","heap_used_bytes","render_width","render_height","render_scale","fps_cap","observer_cpu_ms","traffic_render_candidates","main_thread_long_task_count","main_thread_long_task_ms"];

const IDENTITY=["session_id","build_id","traffic_visuals","metadata"];
function identity(input:Record<string,unknown>,buildId:string|undefined):boolean{
 if(typeof input["session_id"]!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input["session_id"])||
 typeof input["build_id"]!=="string"||!/^[a-f0-9]{40}$/.test(input["build_id"])||
 (buildId&&input["build_id"]!==buildId)||!one(input["traffic_visuals"],["on","off"]))return false;
 const metadata=input["metadata"];
 return object(metadata)&&shape(metadata,[...METADATA_NUM,...Object.keys(METADATA_STR)])&&
 Object.entries(metadata).every(([k,v])=>METADATA_NUM.includes(k)?nullable(v,16384):one(v,METADATA_STR[k]??[]))&&metadata["route"]==="north-heights-preview";
}
function validateRuntime(input:Record<string,unknown>,buildId:string|undefined,detailed:boolean):boolean{
 if(!shape(input,[...IDENTITY,"sample_no","elapsed_ms","playable_elapsed_ms","metrics",...(detailed?["record_type","experiment"]:[])])||
 !identity(input,buildId)||detailed&&input["experiment"]!=="baseline"||
 !integer(input["sample_no"],179)||!integer(input["elapsed_ms"],86400000)||!integer(input["playable_elapsed_ms"],86400000)||
 Number(input["playable_elapsed_ms"])>Number(input["elapsed_ms"]))return false;
 const metrics=input["metrics"],numeric=detailed?[...RUNTIME_NUM,...DETAIL_RUNTIME_NUM]:RUNTIME_NUM;
 const textEnums:Record<string,readonly string[]>={motion:["stationary","moving","mixed","unknown"],quality:["Low","Medium","High","Ultra","unknown"],...(detailed?DETAIL_RUNTIME_TEXT:{})};
 if(!object(metrics)||!shape(metrics,[...numeric,...Object.keys(textEnums),"shadows"])||
 !Object.entries(metrics).every(([k,v])=>numeric.includes(k)?nullable(v,Number.MAX_SAFE_INTEGER):k==="shadows"?typeof v==="boolean":one(v,textEnums[k]??[])))return false;
 if(detailed){
  if(!DETAIL_RUNTIME_NUM.every(k=>Object.hasOwn(metrics,k))||!Object.keys(DETAIL_RUNTIME_TEXT).every(k=>Object.hasOwn(metrics,k)))return false;
  const steps=["player","traffic","pedestrian","other"].reduce((sum,c)=>sum+Number(metrics["physics_"+c+"_steps"]),0);
  if(steps!==metrics["physics_steps"])return false;
 }
 return typeof metrics["frames"]==="number"&&metrics["frames"]>0;
}
function validateStartup(input:Record<string,unknown>,buildId:string|undefined):boolean{
 if(!shape(input,[...IDENTITY,"record_type","experiment","outcome","elapsed_ms","first_playable_ms","snapshot_elapsed_ms","long_task_ms","long_task_count","stages","resources"])||
 !identity(input,buildId)||input["experiment"]!=="baseline"||!one(input["outcome"],["playable","failed","aborted"])||
 !integer(input["elapsed_ms"],86400000)||!integer(input["snapshot_elapsed_ms"],86400000)||
 Number(input["snapshot_elapsed_ms"])<Number(input["elapsed_ms"])||
 input["first_playable_ms"]!==(input["outcome"]==="playable"?input["elapsed_ms"]:null)||
 !nullable(input["long_task_ms"],86400000)||!(input["long_task_count"]===null||integer(input["long_task_count"],Number.MAX_SAFE_INTEGER)))return false;
 const stages=input["stages"],resources=input["resources"],seen=new Set<string>(),elapsed=Number(input["elapsed_ms"]);
 if(!Array.isArray(stages)||stages.length>STARTUP_RECORD_MAX||!stages.every((stage:unknown)=>{
  if(!object(stage)||!shape(stage,["id","state","started_ms","ended_ms","duration_ms","source_bytes"])||
   typeof stage["id"]!=="string"||!isStartupStageId(stage["id"])||seen.has(stage["id"])||!one(stage["state"],["loading","loaded","failed"])||
   !integer(stage["started_ms"],elapsed)||!integer(stage["duration_ms"],elapsed)||
   !(stage["source_bytes"]===null||integer(stage["source_bytes"],Number.MAX_SAFE_INTEGER)))return false;
  const end=stage["ended_ms"];
  if(stage["state"]==="loading"?end!==null:!integer(end,elapsed)||Number(end)<Number(stage["started_ms"]))return false;
  if(Math.abs((end===null?elapsed:Number(end))-Number(stage["started_ms"])-Number(stage["duration_ms"]))>1)return false;
  seen.add(stage["id"]);return true;
 }))return false;
 if(!object(resources)||!shape(resources,STARTUP_RESOURCE_KEYS)||!STARTUP_RESOURCE_KEYS.every(k=>integer(resources[k],Number.MAX_SAFE_INTEGER)))return false;
 return Number(resources["network_observed"])+Number(resources["cache_or_worker"])+Number(resources["unknown"])===resources["resource_count"]&&Number(resources["failed"])<=Number(resources["resource_count"]);
}
function validate(input:unknown,buildId:string|undefined):boolean{
 if(!object(input))return false;
 if(input["record_type"]==="startup_v2")return validateStartup(input,buildId);
 return validateRuntime(input,buildId,input["record_type"]==="runtime_v2");
}
const json=(status:number,message:string)=>new Response(JSON.stringify({status:message}),{
 status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
export async function handlePerformanceAB(req:Request,environment=process.env["VERCEL_ENV"],
 buildId=process.env["VERCEL_GIT_COMMIT_SHA"]):Promise<Response>{
 if(environment!=="preview")return json(404,"not_found");
 if(req.method==="GET"){
  console.info("[AOB_PERF_AB_READY]");
  return json(200,"ready");
 }
 if(req.method!=="POST")return json(405,"method_not_allowed");
 const origin=req.headers.get("origin"),site=req.headers.get("sec-fetch-site");
 if(origin!==new URL(req.url).origin||(site&&site!=="same-origin"))return json(403,"cross_origin");
 if(!req.headers.get("content-type")?.startsWith("application/json"))return json(415,"json_required");
 if(Number(req.headers.get("content-length")??0)>MAX_BYTES)return json(413,"too_large");
 let input:unknown;
 try{
  if(!req.body)return json(400,"missing_body");
  const reader=req.body.getReader(),decoder=new TextDecoder();let total=0,body="";
  for(;;){
   const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;
   if(total>MAX_BYTES){await reader.cancel();return json(413,"too_large");}
   body+=decoder.decode(value,{stream:true});
  }
  input=JSON.parse(body+decoder.decode());
 }catch{return json(400,"invalid_json");}
 if(!validate(input,buildId))return json(422,"invalid_payload");
 console.info((object(input)&&input["record_type"]?"[AOB_PERF_P0] ":"[AOB_PERF_AB] ")+JSON.stringify(input));
 return json(202,"recorded");
}
