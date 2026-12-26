import { expect, it } from "vitest";
import { districtMix } from "@/game/audio/heights-ambience";
import { NORTH_HEIGHTS_PARKING_LOTS_010 } from "@/game/experiments/north-heights-spatial-plan-010";

const yard = { x: 32, z: 32 };
const map = {
  parkingLots: NORTH_HEIGHTS_PARKING_LOTS_010,
  lotSpecs: [
    {
      id: "a",
      seed: "a",
      position: { ...yard, y: 0 },
      archetype: "residential" as const,
      yawRadians: 0,
    },
    {
      id: "b",
      seed: "b",
      position: { x: 96, z: 32, y: 0 },
      archetype: "office" as const,
      yawRadians: 0,
    },
  ],
  treeLocations: [{ ...yard, y: 0, size: 1, angle: 0 }],
};
it("mixes shops, gardens, leaves, night insects and faint daytime birds by location", () => {
  const day = districtMix(map, yard, 1, 12, false);
  const night = districtMix(map, yard, 1, 23, false);
  const shops = districtMix(map, { x: 96, z: 32 }, 1, 12, false);
  expect(day.levels[2]).toBeGreaterThan(shops.levels[2]!);
  expect(shops.levels[1]).toBeGreaterThan(day.levels[1]!);
  expect(night.levels[3]).toBeGreaterThan(day.levels[3]!);
  expect(day.levels[4]).toBeGreaterThan(night.levels[4]!);
  expect(night.levels[0]).toBeLessThan(day.levels[0]!);
});
it("locates parking reflections, marked crossings and high exposed wind", () => {
  const lot = NORTH_HEIGHTS_PARKING_LOTS_010[0]!;
  expect(districtMix(map, lot, 1, 12, false).echo).toBe(1);
  expect(districtMix(map, yard, 1, 12, false).echo).toBe(0);
  expect(districtMix(map, { x: -256 + 9.55, z: -256 }, 1, 12, false).crossing).toBeCloseTo(1);
  expect(districtMix(map, yard, 1, 12, false).crossing).toBe(0);
  expect(districtMix(map, yard, 28, 12, false).wind).toBe(1);
  expect(districtMix(map, yard, 28, 12, true).wind).toBe(0);
});
it("dampens bird and insect activity as rain builds and raises tree rustle under cloud", () => {
  const clear = districtMix(map, yard, 1, 12, false);
  const dark = districtMix(map, yard, 1, 12, false, { cover: 1, rain: 0 });
  const rain = districtMix(map, yard, 1, 12, false, { cover: 1, rain: 1 });
  expect(dark.levels[2]).toBeGreaterThan(clear.levels[2]!);
  expect(dark.levels[4]).toBeLessThan(clear.levels[4]!);
  expect(rain.levels[4]).toEqual(0);
});
