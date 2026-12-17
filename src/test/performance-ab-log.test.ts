import {describe,it,expect,vi} from "vitest";
import {handlePerformanceAB} from "@/lib/server/performance-ab-log";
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
