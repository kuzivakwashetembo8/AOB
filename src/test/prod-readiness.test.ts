import { describe, expect, it } from "vitest";
import {
  acceptance,
  limit,
  progress,
  report,
  shipped,
  tasks,
  type AndroidReport,
} from "@/ui/readiness/checklist";

const passing: AndroidReport = {
  revision: "sample",
  bytes: limit - 1,
  minutes: 30,
  crashed: false,
  smooth: true,
  qualityVerified: true,
  offlineVerified: true,
};
describe("Production readiness", () => {
  it("awards checks from project evidence", () => {
    const sample = { title: "Sample", summary: "", criteria: "test" };
    expect(progress([sample, { ...sample, evidence: "tested" }]).percent).toBe(50);
    expect(progress([sample, { ...sample, evidence: " " }]).done).toBe(0);
    expect(
      progress(
        [...tasks, ...shipped, ...acceptance(passing)].map((item) => ({
          ...item,
          evidence: "passed",
        })),
      ).percent,
    ).toBe(100);
  });
  it.each([
    { bytes: limit },
    { bytes: 0 },
    { offlineVerified: false },
    { minutes: 29 },
    { minutes: null },
    { crashed: true },
    { smooth: false },
    { qualityVerified: false },
  ])("blocks release with %o", (change) => {
    expect(progress(acceptance({ ...passing, ...change })).done).toBe(2);
  });
  it("accepts a complete passing report", () =>
    expect(progress(acceptance(passing)).percent).toBe(100));
});

it("keeps the phone test pending after an offline launch and a simulation pass", () => {
  const items = acceptance({
    ...passing,
    minutes: null,
    smooth: false,
    offlineTest: "Cold launch in airplane mode.",
  });
  expect(items[2]?.evidence).toContain("Cold launch in airplane mode.");
  expect(items[0]?.evidence).toBeUndefined();
  expect(progress([...tasks, ...shipped, ...items])).toEqual({ done: 10, total: 11, percent: 90 });
});

it("attributes gameplay, APK size and the earlier airplane-mode test to the tested builds", () => {
  const checks = acceptance(report);
  expect(checks[0]?.evidence).toContain("30-minute Android session on b735da2");
  expect(checks[2]?.evidence).toContain("156,538,331 bytes on b735da2");
  expect(checks[2]?.evidence).toContain("Offline test on 662b341");
  expect(progress([...tasks, ...shipped, ...checks])).toEqual({
    done: 11,
    total: 11,
    percent: 100,
  });
});
