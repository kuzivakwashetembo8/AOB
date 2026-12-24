import {describe,it,expect,vi} from "vitest";
import {handlePerformanceAB} from "@/lib/server/performance-ab-log";
import {DETAIL_RUNTIME_NUM} from "@/game/performance/performance-baseline-schema";
const origin="https://preview.example.com",sha="a".repeat(40);
const payload={session_id:"12345678-1234-4123-8123-123456789abc",build_id:sha,
 traffic_visuals:"off",sample_no:0,elapsed_ms:30000,playable_elapsed_ms:15000,
 metadata:{route:"north-heights-preview",browser_family:"chrome"},
 metrics:{frames:300,fps:20,traffic_visible:0,traffic_render_candidates:8,main_thread_long_task_ms:null}};
const post=(data:unknown,from=origin)=>new Request(origin+"/api/performance-ab",{method:"POST",
 headers:{"content-type":"application/json",origin:from},body:JSON.stringify(data)});
describe("preview-only traffic A/B Vercel log ingest",()=>{
 it("accepts measured schema, emits one structured log, and returns an acknowledgement",async()=>{
  const log=vi.spyOn(console,"info").mockImplementation(()=>{});
  try{
   const r=await handlePerformanceAB(post(payload),"preview",sha);
   expect(r.status).toBe(202);
   expect(log).toHaveBeenCalledTimes(1);
   expect(log).toHaveBeenCalledWith("[AOB_PERF_AB] "+JSON.stringify(payload));
  }finally{log.mockRestore();}
 });
 it("accepts terminal startup and attributed runtime without changing the legacy record",async()=>{
  const startup={record_type:"startup_v2",experiment:"baseline",session_id:payload.session_id,build_id:sha,
   traffic_visuals:"on",metadata:payload.metadata,outcome:"playable",elapsed_ms:1000,first_playable_ms:1000,
   snapshot_elapsed_ms:1001,long_task_ms:null,long_task_count:null,
   stages:[{id:"fleet:import:cybertruck",state:"loaded",started_ms:1,ended_ms:11,duration_ms:10,source_bytes:10}],
   resources:{resource_count:1,network_observed:1,cache_or_worker:0,unknown:0,failed:0,observed_transfer_bytes:10,observed_decoded_bytes:10}};
  const runtime={...payload,traffic_visuals:"on",record_type:"runtime_v2",experiment:"baseline",metrics:{...payload.metrics,
   ...Object.fromEntries(DETAIL_RUNTIME_NUM.map(k=>[k,0])),physics_steps:2,physics_player_steps:1,physics_traffic_steps:1,
   weather_condition:"Clear",actor_mode:"walk"}};
  const log=vi.spyOn(console,"info").mockImplementation(()=>{});
  try{
   expect((await handlePerformanceAB(post(startup),"preview",sha)).status).toBe(202);
   expect((await handlePerformanceAB(post(runtime),"preview",sha)).status).toBe(202);
   expect(log).toHaveBeenCalledWith("[AOB_PERF_P0] "+JSON.stringify(startup));
   expect(log).toHaveBeenCalledWith("[AOB_PERF_P0] "+JSON.stringify(runtime));
   expect((await handlePerformanceAB(post({...runtime,experiment:"p1"}),"preview",sha)).status).toBe(202);
   expect((await handlePerformanceAB(post({...startup,experiment:"p1"}),"preview",sha)).status).toBe(202);
   const p2={...runtime,experiment:"p2",metrics:{...runtime.metrics,building_detail_indices:36000,
    building_skyline_indices:7200,building_detail_blocks:9,building_resident_blocks:25,building_prepared_blocks:16}};
   expect((await handlePerformanceAB(post(p2),"preview",sha)).status).toBe(202);
   expect((await handlePerformanceAB(post({...startup,experiment:"p2"}),"preview",sha)).status).toBe(202);
   expect(log.mock.calls.some(([line])=>typeof line==="string"&&line.startsWith("[AOB_PERF_COMPARE]")&&line.includes('"experiment":"p2"')&&line.includes('"building_detail_indices":36000'))).toBe(true);
   expect(log.mock.calls.some(([line])=>typeof line==="string"&&line.startsWith("[AOB_PERF_COMPARE]")&&line.includes('"experiment":"p1"'))).toBe(true);
   expect((await handlePerformanceAB(post({...runtime,experiment:"unknown"}),"preview",sha)).status).toBe(422);
   expect((await handlePerformanceAB(post({...startup,stages:[{...startup.stages[0],id:"private-url"}]}),"preview",sha)).status).toBe(422);
   expect((await handlePerformanceAB(post({...startup,outcome:"aborted",first_playable_ms:null}),"preview",sha)).status).toBe(202);
   expect((await handlePerformanceAB(post({...runtime,metrics:{...runtime.metrics,physics_steps:3}}),"preview",sha)).status).toBe(422);
   expect((await handlePerformanceAB(post({...payload,metrics:runtime.metrics}),"preview",sha)).status).toBe(422);
  }finally{log.mockRestore();}
 });
 it("rejects production, cross-origin requests, wrong builds, unknown fields and invalid values",async()=>{
  const log=vi.spyOn(console,"info").mockImplementation(()=>{});
  try{
   expect((await handlePerformanceAB(post(payload),"production",sha)).status).toBe(404);
   expect((await handlePerformanceAB(post(payload,"https://other.example"),"preview",sha)).status).toBe(403);
   expect((await handlePerformanceAB(post({...payload,build_id:"b".repeat(40)}),"preview",sha)).status).toBe(422);
   expect((await handlePerformanceAB(post({...payload,metadata:{...payload.metadata,user_agent:"raw"}}),"preview",sha)).status).toBe(422);
   expect((await handlePerformanceAB(post({...payload,metrics:{...payload.metrics,fps:"bad"}}),"preview",sha)).status).toBe(422);
   expect((await handlePerformanceAB(post({...payload,extra:"x".repeat(9000)}),"preview",sha)).status).toBe(413);
   expect(log).not.toHaveBeenCalled();
  }finally{log.mockRestore();}
 });
});
