import { expect, it } from "vitest";
import { northHeightsProfile } from "../game/performance/north-heights-profile";

const accepted = northHeightsProfile(
  "?perfCase=p2&trafficVisuals=on&fleetBatches=on&worldPerf=1&mobileBudget=on&trafficShells=on",
  false,
  "preview",
);
it("launches the accepted fleet and clarity profile from both regular menus", () => {
  expect(accepted).toEqual({
    trafficVisualsEnabled: true,
    residentUpperFloors: true,
    streamBuildings: true,
    fleetDrawBatches: true,
    trafficShells: true,
    mobileBudget: true,
    gpuQueue: true,
    adaptiveScale: false,
  });
  expect(northHeightsProfile("", true, "preview")).toEqual(accepted);
  expect(northHeightsProfile("", false, "preview")).toEqual(accepted);
  expect(northHeightsProfile("", false, "production")).toEqual(accepted);
  expect(northHeightsProfile("?trafficVisuals=off&adaptiveScale=on", true, "preview")).toEqual(
    accepted,
  );
});
it("keeps independent experimental controls on web previews", () => {
  const control = northHeightsProfile("?trafficVisuals=off&perfCase=baseline", false, "preview");
  expect(control.trafficVisualsEnabled).toBe(false);
  expect(control.streamBuildings).toBe(false);
  expect(control.mobileBudget).toBe(false);
});

it("keeps building distance active with unrelated URL parameters", () => {
  expect(northHeightsProfile("?worldPerf=1", false, "preview").streamBuildings).toBe(true);
  expect(northHeightsProfile("", false, "development").streamBuildings).toBe(true);
  expect(northHeightsProfile("?perfCase=p1", false, "preview").streamBuildings).toBe(false);
});
