import {describe,expect,it} from "vitest";
import {PerformanceWindow} from "@/game/performance/performance-window";
import {collectOperation,performanceTelemetryEnabled,trafficVisualCohort,trafficABEnabled,legacyRuntimeMetrics,performanceBaselineEnabled,performanceExperiment} from "@/game/performance/performance-telemetry";
import {startupSummary} from "@/game/performance/performance-startup-summary";
import type {AuditSnapshot,AuditRow} from "@/lib/real-loading-ledger";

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
 it("selects the versioned baseline explicitly, independent of traffic visibility",()=>{
  expect(performanceBaselineEnabled("?perfCase=baseline","preview")).toBe(true);
  expect(performanceExperiment("?perfCase=p1","preview")).toBe("p1");
  expect(performanceExperiment("?perfCase=p1&performanceTelemetry=0","preview")).toBe("p1");
  expect(performanceExperiment("?perfCase=p1","production")).toBeNull();
  expect(performanceExperiment("?perfCase=p2","preview")).toBe("p2");
  expect(performanceExperiment("?perfCase=p2&performanceTelemetry=0","preview")).toBe("p2");
  expect(performanceExperiment("?perfCase=p2","production")).toBeNull();
  expect(trafficVisualCohort("?perfCase=baseline","preview")).toBe("on");
  expect(performanceBaselineEnabled("?perfCase=baseline&performanceTelemetry=0","preview")).toBe(false);
  expect(performanceBaselineEnabled("?perfCase=baseline","production")).toBe(false);
  expect(performanceBaselineEnabled("?trafficVisuals=on","preview")).toBe(false);
  expect(legacyRuntimeMetrics({fps:30,physics_player_steps:2,weather_condition:"Rain"})).toEqual({fps:30});
 });
 it("attributes every step, query and phase without changing the legacy window",()=>{
  const window=new PerformanceWindow(true);
  window.record(0,10,false);window.physicsStep(2,"player");window.physicsStep(3,"traffic");
  window.physicsStep(4,"pedestrian");window.physicsStep(5);window.playerQuery(1.5);
  window.phase("walk_update",6);window.ticks("walk",2);window.record(1200,20,false);
  window.pause();window.record(2400,10,false);
  const metrics=window.take()!;
  expect(metrics).toMatchObject({physics_steps:4,physics_player_steps:1,physics_traffic_steps:1,physics_pedestrian_steps:1,
   physics_other_steps:1,physics_player_step_ms:2,physics_traffic_step_ms:3,physics_pedestrian_step_ms:4,physics_other_step_ms:5,
   physics_player_queries:1,physics_player_query_ms:1.5,walk_update_ms:6,walk_ticks:2,window_gaps:1,
   interval_samples:1,interval_sum_ms:1200,over_1000ms:1});
  window.record(2416,3,false);
  expect(window.take()).toMatchObject({physics_steps:0,physics_player_steps:0,walk_ticks:0,window_gaps:0});
  const legacy=new PerformanceWindow();legacy.record(100,2,false);
  expect(legacy.take()).not.toHaveProperty("physics_player_steps");
 });
 it("captures only approved startup stages and game transfer evidence at the terminal boundary",()=>{
  const stages:AuditRow[]=[
   {...row,id:"nh:stage:4",kind:"world",label:"Loading final North Heights traffic fleet",startedMs:5,endedMs:40},
   {...row,id:"fleet:import:cybertruck",kind:"asset",label:"private ignored",startedMs:7,endedMs:50},
   {...row,id:"fleet:import:unknown",kind:"asset",startedMs:7,endedMs:20},
   {...row,label:"https://private.invalid/GLBs/car.glb",id:"external"},
   {...row,id:"late",endedMs:70},
   {...row,id:"network",cacheEvidence:"network-observed",bytes:23,transferBytes:30},
   row
  ];
  const snapshot={rows:stages} as AuditSnapshot;
  const summary=startupSummary(snapshot,45);
  expect(summary.stages).toEqual([
   {id:"fleet_load",state:"loaded",started_ms:5,ended_ms:40,duration_ms:35,source_bytes:row.bytes},
   {id:"fleet:import:cybertruck",state:"loading",started_ms:7,ended_ms:null,duration_ms:38,source_bytes:null}
  ]);
  expect(summary.resources).toMatchObject({resource_count:2,network_observed:1,cache_or_worker:1,unknown:0,observed_transfer_bytes:30,observed_decoded_bytes:3365539});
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
