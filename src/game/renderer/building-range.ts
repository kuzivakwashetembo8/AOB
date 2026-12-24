/** North Heights blocks are 64 m across. The centre block is always visible. */
export const buildingRanges = ["Near", "Extended", "Far"] as const;
export type BuildingRange = (typeof buildingRanges)[number];

export function normalizeBuildingRange(value: unknown): BuildingRange {
  return value === "Extended" || value === "Far" ? value : "Near";
}

export function buildingRadius(range: BuildingRange): 1 | 2 | 3 {
  return range === "Far" ? 3 : range === "Extended" ? 2 : 1;
}
