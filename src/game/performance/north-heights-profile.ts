import { performanceExperiment, trafficVisualCohort } from "./performance-telemetry";
declare const __GTD_RELEASE_ENV__: string;

// The launcher has no preview query string. Ship the accepted presentation
// independently of the experimental telemetry and cohort gates.
export function northHeightsProfile(
  search: string,
  native: boolean,
  environment = __GTD_RELEASE_ENV__,
) {
  if (native || environment === "production" || (environment === "preview" && !search))
    return {
      trafficVisualsEnabled: true,
      residentUpperFloors: true,
      streamBuildings: true,
      fleetDrawBatches: true,
      trafficShells: true,
      mobileBudget: true,
      gpuQueue: true,
      adaptiveScale: false,
    };
  const params = new URLSearchParams(search);
  const experiment = performanceExperiment(search, environment);
  return {
    trafficVisualsEnabled: trafficVisualCohort(search, environment) === "on",
    residentUpperFloors: experiment === "p1" || experiment === "p2",
    // Only explicit comparison runs use the old district-wide draw path.
    streamBuildings: experiment === null || experiment === "p2",
    fleetDrawBatches: params.get("fleetBatches") !== "off",
    trafficShells: params.get("trafficShells") === "on",
    mobileBudget: params.get("mobileBudget") === "on",
    gpuQueue: params.get("gpuQueue") !== "off",
    adaptiveScale: params.get("adaptiveScale") === "on",
  };
}
