import {describe,expect,it} from "vitest";
import {PerformanceWindow} from "@/game/performance/performance-window";
import {collectOperation,performanceTelemetryEnabled,trafficVisualCohort,trafficABEnabled,legacyRuntimeMetrics} from "@/game/performance/performance-telemetry";
import type {AuditRow} from "@/lib/real-loading-ledger";

const row:AuditRow={id:"transfer:42:/GLBs/Cars/AOB_Cybertruck.glb",
 label:"/GLBs/Cars/AOB_Cybertruck.glb",kind:"resource",state:"loaded",
 startedMs:10,endedMs:30,durationMs:20,detail:"transfer only",bytes:3365516,
 transferBytes:null,error:null,cacheEvidence:"cache-or-service-worker"};

describe("A.O.B. preview performance telemetry",()=>{
 it("is preview only with an explicit comparison off-switch",()=>{
  expect(performanceTelemetryEnabled("","preview")).toBe(true);
  expect(performanceTelemetryEnabled("?performanceTelemetry=0","preview")).toBe(false);
  expect(performanceTelemetryEnabled("","production")).toBe(false);
  expect(performanceTelemetryEnabled("","development")).toBe(false);
 });
 it("enables traffic rendering by default and gates the hidden cohort to preview only",()=>{
  expect(trafficVisualCohort("","preview")).toBe("on");
  expect(trafficVisualCohort("?trafficVisuals=on","preview")).toBe("on");
  expect(trafficVisualCohort("?trafficVisuals=off&cacheCohort=warm","preview")).toBe("off");
  expect(trafficVisualCohort("?trafficVisuals=off","production")).toBe("on");
  expect(trafficVisualCohort("?trafficVisuals=off","development")).toBe("on");
  expect(trafficVisualCohort("?trafficVisuals=unknown","preview")).toBe("on");
 });
 it("routes only explicit preview cohorts to the experimental transport",()=>{
  expect(trafficABEnabled("?trafficVisuals=on","preview")).toBe(true);
  expect(trafficABEnabled("?trafficVisuals=off","preview")).toBe(true);
  expect(trafficABEnabled("","preview")).toBe(false);
  expect(trafficABEnabled("?trafficVisuals=unknown","preview")).toBe(false);
  expect(trafficABEnabled("?trafficVisuals=off","production")).toBe(false);
  expect(trafficABEnabled("?trafficVisuals=on&performanceTelemetry=0","preview")).toBe(false);
  expect(legacyRuntimeMetrics({fps:30,traffic_render_candidates:8,main_thread_long_task_count:1,main_thread_long_task_ms:100})).toEqual({fps:30});
 });
 it("preserves observed resource timings without inventing network bytes",()=>{
  const op=collectOperation(row,0)!;
  expect(op.bytes).toBe(3365516);expect(op.transfer_bytes).toBeNull();
  expect(op.cache_evidence).toBe("cache-or-service-worker");expect(op.duration_ms).toBe(20);
  expect(op).not.toHaveProperty("error");expect(op).not.toHaveProperty("detail");
 });
 it("excludes third-party and telemetry resources and bounds ordinal slots",()=>{
  expect(collectOperation({...row,label:"example.org/private?token=x"},0)).toBeNull();
  expect(collectOperation({...row,label:"/api/telemetry/startup"},0)).toBeNull();
  expect(collectOperation(row,1800)).toBeNull();
  expect(collectOperation({...row,label:"/assets/foo.js?token=private"},1)?.label).toBe("/assets/foo.js");
 });
 it("reports real rendered-frame intervals, attributed physics steps and movement",()=>{
  const window=new PerformanceWindow();
  window.record(100,3,false);window.physicsStep(2);
  window.record(116,4,true);window.physicsStep(4);
  window.record(180,5,true);
  const sample=window.take()!;
  expect(sample["frames"]).toBe(3);expect(sample["interval_samples"]).toBe(2);
  expect(sample["fps"]).toBe(25);expect(sample["frame_p95_ms"]).toBe(64);
  expect(sample["over_50ms"]).toBe(1);expect(sample["render_mean_ms"]).toBe(4);
  expect(sample["physics_steps"]).toBe(2);expect(sample["physics_mean_step_ms"]).toBe(3);
  expect(sample["motion"]).toBe("mixed");expect(window.take()).toBeNull();
 });
 it("excludes intentional pause and visibility gaps, not slow visible frames",()=>{
  const window=new PerformanceWindow();
  window.record(0,3,false);window.pause();window.record(5000,4,false);
  window.record(6200,100,false);
  const sample=window.take()!;
  expect(sample["interval_samples"]).toBe(1);expect(sample["frame_max_ms"]).toBe(1200);
  expect(sample["motion"]).toBe("stationary");
 });
 it("bounds interval memory during a high-refresh sample",()=>{
  const window=new PerformanceWindow();
  for(let i=0;i<2500;i++)window.record(i*5,2,true);
  const sample=window.take()!;
  expect(sample["frames"]).toBe(2500);expect(sample["interval_samples"]).toBe(1800);
  expect(sample["fps"]).toBe(200);
 });
});
