// A.O.B. anonymous preview telemetry. All submissions are untrusted;
// enforce allowlists and quotas.
const MAX_BYTES=65536;
const allowedOrigin=(origin:string|null)=>origin!==null&&
 /^https:\/\/age-of-abundance(?:-[a-z0-9-]+)?-kuzivakwashetembo8s-projects\.vercel\.app$/.test(origin);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const num=(v:unknown,max=86400000)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max;
const integer=(v:unknown,max:number)=>num(v,max)&&Number.isInteger(v);
const nullable=(v:unknown,max:number)=>v===null||num(v,max);
const txt=(v:unknown,max:number)=>typeof v==="string"&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v);
const one=(v:unknown,allowed:readonly string[])=>typeof v==="string"&&allowed.includes(v);
const shape=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).every(k=>keys.includes(k));
const METADATA_NUM=["cpu_threads","device_memory_gib","viewport_width","viewport_height","device_pixel_ratio"];
const METADATA_STR:Record<string,string[]>={browser_family:["chrome","edge","firefox","safari","other"],device_class:["mobile","desktop"],network_class:["slow-2g","2g","3g","4g","unknown"],cache_cohort:["cold-declared","warm-declared","unknown"],navigation_type:["navigate","reload","back_forward","prerender","unknown"],route:["north-heights-preview"]};
const RUNTIME_NUM=["frames","interval_samples","fps","frame_p50_ms","frame_p95_ms","frame_p99_ms","frame_max_ms","over_50ms","render_mean_ms","physics_steps","physics_mean_step_ms","draw_calls","active_meshes","active_indices","scene_meshes","materials","textures","rigid_bodies","colliders","traffic_population","traffic_visible","pedestrian_population","heap_used_bytes","render_width","render_height","render_scale","fps_cap","observer_cpu_ms"];
const operation=(x:unknown)=>object(x)&&shape(x,["ordinal","operation_id","label","kind","state","started_ms","ended_ms","duration_ms","bytes","transfer_bytes","cache_evidence"])&&integer(x.ordinal,1799)&&txt(x.operation_id,240)&&txt(x.label,180)&&one(x.kind,["stage","world","asset","resource","physics","render","main-thread"])&&one(x.state,["loading","loaded","failed"])&&num(x.started_ms)&&nullable(x.ended_ms,86400000)&&num(x.duration_ms)&&nullable(x.bytes,2147483647)&&nullable(x.transfer_bytes,2147483647)&&(x.cache_evidence===null||one(x.cache_evidence,["unknown","network-observed","cache-or-service-worker"]));
const sample=(x:unknown)=>object(x)&&shape(x,["sample_no","elapsed_ms","metrics"])&&integer(x.sample_no,179)&&integer(x.elapsed_ms,86400000)&&object(x.metrics)&&shape(x.metrics,[...RUNTIME_NUM,"motion","quality","shadows"])&&Object.entries(x.metrics).every(([k,v])=>RUNTIME_NUM.includes(k)?nullable(v,Number.MAX_SAFE_INTEGER):k==="motion"?one(v,["stationary","moving","mixed","unknown"]):k==="quality"?one(v,["Low","Medium","High","Ultra","unknown"]):typeof v==="boolean");
const error=(x:unknown)=>object(x)&&shape(x,["error_no","elapsed_ms","code"])&&integer(x.error_no,1863)&&integer(x.elapsed_ms,86400000)&&one(x.code,["startup-operation-failed","runtime-error","unhandled-rejection"]);
function validate(p:unknown):boolean{
 if(!object(p)||!shape(p,["session_id","build_id","environment","elapsed_ms","outcome","metadata","operations","samples","errors"]))return false;
 if(typeof p.session_id!=="string"||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(p.session_id)||
 typeof p.build_id!=="string"||!(/^[a-f0-9]{40}$/.test(p.build_id))||p.environment!=="preview"||!integer(p.elapsed_ms,86400000)||!one(p.outcome,["loading","playable","failed","aborted"]))return false;
 if(!object(p.metadata)||!shape(p.metadata,[...METADATA_NUM,...Object.keys(METADATA_STR)])||
 !Object.entries(p.metadata).every(([k,v])=>METADATA_NUM.includes(k)?nullable(v,16384):one(v,METADATA_STR[k]??[])))return false;
 return Array.isArray(p.operations)&&p.operations.length<=100&&p.operations.every(operation)&&
  Array.isArray(p.samples)&&p.samples.length<=20&&p.samples.every(sample)&&
  Array.isArray(p.errors)&&p.errors.length<=64&&p.errors.every(error);
}
Deno.serve(async req=>{
 const origin=req.headers.get("origin");
 const headers:Record<string,string>={"Vary":"Origin","Cache-Control":"no-store","Content-Type":"application/json"};
 if(allowedOrigin(origin)){
  headers["Access-Control-Allow-Origin"]=origin!;
  headers["Access-Control-Allow-Headers"]="authorization, apikey, content-type";
  headers["Access-Control-Allow-Methods"]="POST, OPTIONS";
 }
 const response=(status:number,code:string)=>new Response(JSON.stringify({status:code}),{status,headers});
 if(!allowedOrigin(origin))return response(403,"origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return response(405,"method");
 // Anonymous preview ingestion: no player authentication is required.
 // Supabase's gateway JWT verification is disabled for this function only.
 // The legacy public project JWT adds no caller identity; never compare it
 // against runtime secrets or forward any caller-supplied Authorization.
 // Origin, request validation, SQL quotas and service-only database access
 // remain enforced. Treat every submitted measurement as untrusted.
 if(!req.headers.get("content-type")?.startsWith("application/json"))return response(415,"content_type");
 if(Number(req.headers.get("content-length")??"0")>MAX_BYTES)return response(413,"body_too_large");
 let input:unknown;
 try{
  if(!req.body)return response(400,"body");
  const reader=req.body.getReader(),decoder=new TextDecoder();let total=0,body="";
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;
   if(total>MAX_BYTES){await reader.cancel();return response(413,"body_too_large");}
   body+=decoder.decode(value,{stream:true});
  }
  body+=decoder.decode();input=JSON.parse(body);
 }catch{return response(400,"invalid_json");}
 if(!validate(input))return response(422,"invalid_payload");
 // A browser timing entry may report an end before its start (e.g. an
 // unavailable responseEnd). Preserve the observed duration and start;
 // store the inconsistent end as unavailable rather than invent a time.
 const batch=input as {operations:Array<{started_ms:number;ended_ms:number|null}>};
 for(const op of batch.operations){
  if(op.ended_ms!==null&&op.ended_ms<op.started_ms)op.ended_ms=null;
 }
 const base=Deno.env.get("SUPABASE_URL"),secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!base||!secret)return response(503,"not_configured");
 try{
  const r=await fetch(base+"/rest/v1/rpc/ingest_performance_batch",{
   method:"POST",headers:{"apikey":secret,"Authorization":"Bearer "+secret,"Content-Type":"application/json"},
   body:JSON.stringify({p:input}),signal:AbortSignal.timeout(7000)
  });
  if(!r.ok)return response(503,"database_write");
  if(await r.json()!==true)return response(429,"quota");
  return response(200,"accepted");
 }catch{return response(503,"unavailable");}
});
