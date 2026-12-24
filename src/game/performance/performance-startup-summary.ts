import type {AuditSnapshot,AuditRow} from "@/lib/real-loading-ledger";
import {isStartupStageId,STARTUP_RECORD_MAX} from "./performance-baseline-schema";

const stagePrefixes=[
 ["Generating North Heights","city_build"],
 ["North Heights roads joined","tree_import"],
 ["Building Rapier terrain","static_physics"],
 ["Loading final North Heights traffic fleet","fleet_load"],
 ["Loading Agent Reese","player_reese"],
 ["Loading the accepted GTD UAL humanoid","player_ual"],
 ["North Heights WALK physics ready","first_draw"],
] as const;
function canonicalStage(row:AuditRow):string|null{
 if(isStartupStageId(row.id))return row.id;
 if(!row.id.startsWith("nh:stage:")||row.kind!=="world")return null;
 return stagePrefixes.find(([prefix])=>row.label.startsWith(prefix))?.[1]??null;
}
export function startupSummary(snapshot:AuditSnapshot,terminalAt:number){
 const stages:{id:string;state:AuditRow["state"];started_ms:number;ended_ms:number|null;duration_ms:number;source_bytes:number|null}[]=[];
 const resources={resource_count:0,network_observed:0,cache_or_worker:0,unknown:0,failed:0,
  observed_transfer_bytes:0,observed_decoded_bytes:0};
 const seen=new Set<string>();
 for(const row of snapshot.rows){
  if(!Number.isFinite(row.startedMs)||row.startedMs<0||row.startedMs>terminalAt)continue;
  // Only completed same-origin game resources before the recorded terminal boundary.
  if(row.kind==="resource"){
   if(row.endedMs===null||!Number.isFinite(row.endedMs)||row.endedMs<row.startedMs||row.endedMs>terminalAt||!/^\/(assets|GLBs|offline001|textures|icons|audio|fonts)\//.test(row.label))continue;
   resources.resource_count++;
   if(row.cacheEvidence==="network-observed")resources.network_observed++;
   else if(row.cacheEvidence==="cache-or-service-worker")resources.cache_or_worker++;
   else resources.unknown++;
   if(row.state==="failed")resources.failed++;
   if(row.transferBytes!==null&&Number.isFinite(row.transferBytes)&&row.transferBytes>0)resources.observed_transfer_bytes+=row.transferBytes;
   if(row.bytes!==null&&Number.isFinite(row.bytes)&&row.bytes>0)resources.observed_decoded_bytes+=row.bytes;
   continue;
  }
  const id=canonicalStage(row);
  if(!id||seen.has(id)||stages.length>=STARTUP_RECORD_MAX)continue;
  seen.add(id);
  const completed=row.endedMs!==null&&row.endedMs>=row.startedMs&&row.endedMs<=terminalAt;
  const end=completed?row.endedMs:null;
  stages.push({id,state:completed?row.state:"loading",started_ms:Math.round(row.startedMs),
   ended_ms:end===null?null:Math.round(end),duration_ms:Math.round((end??terminalAt)-row.startedMs),
   source_bytes:completed&&row.bytes!==null&&Number.isFinite(row.bytes)&&row.bytes>=0?row.bytes:null});
 }
 return {stages,resources};
}
