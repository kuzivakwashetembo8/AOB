/** Temporary preview-only traffic A/B log sink. These observations are anonymous
 * and untrusted; no storage service, credentials, arbitrary text or CORS.
 */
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

function validate(input:unknown,buildId:string|undefined):boolean{
 if(!object(input)||!shape(input,["session_id","build_id","traffic_visuals","sample_no","elapsed_ms","playable_elapsed_ms","metadata","metrics"]))return false;
 if(typeof input["session_id"]!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input["session_id"])||
 typeof input["build_id"]!=="string"||!/^[a-f0-9]{40}$/.test(input["build_id"])||
 (buildId&&input["build_id"]!==buildId)||!one(input["traffic_visuals"],["on","off"])||
 !integer(input["sample_no"],179)||!integer(input["elapsed_ms"],86400000)||!integer(input["playable_elapsed_ms"],86400000)||
 Number(input["playable_elapsed_ms"])>Number(input["elapsed_ms"]))return false;
 const metadata=input["metadata"],metrics=input["metrics"];
 if(!object(metadata)||!shape(metadata,[...METADATA_NUM,...Object.keys(METADATA_STR)])||
 !Object.entries(metadata).every(([k,v])=>METADATA_NUM.includes(k)?nullable(v,16384):one(v,METADATA_STR[k]??[])))return false;
 if(!object(metrics)||!shape(metrics,[...RUNTIME_NUM,"motion","quality","shadows"])||
 !Object.entries(metrics).every(([k,v])=>RUNTIME_NUM.includes(k)?nullable(v,Number.MAX_SAFE_INTEGER):k==="motion"?one(v,["stationary","moving","mixed","unknown"]):k==="quality"?one(v,["Low","Medium","High","Ultra","unknown"]):typeof v==="boolean"))return false;
 return metadata["route"]==="north-heights-preview"&&typeof metrics["frames"]==="number"&&metrics["frames"]>0;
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
 console.info("[AOB_PERF_AB] "+JSON.stringify(input));
 return json(202,"recorded");
}
