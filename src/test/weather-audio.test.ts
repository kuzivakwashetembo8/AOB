import { expect, it } from "vitest";
import { NorthHeightsAtmosphereModel022 } from "@/game/atmosphere/nh022-atmosphere-model";
import { puddleAt, sprayLevel, weatherBlend } from "@/game/audio/weather-audio";

const state = new NorthHeightsAtmosphereModel022(1).render;
it("follows the same interpolated rain and storm envelopes as the renderer", () => {
  const from = { ...state.from, condition: "Rain" as const };
  const to = { ...state.to, condition: "Thunderstorm" as const };
  const blend = weatherBlend({ ...state, from, to, blend: 0.5 });
  expect(blend.rain).toBeCloseTo(0.86);
  expect(blend.storm).toBe(0.5);
  expect(blend.cover).toBe(1);
});
it("keeps overcast dry while varying its wind", () => {
  const to = { ...state.to, condition: "Overcast" as const };
  const sky = { ...state, to, blend: 1 };
  const cloudy = weatherBlend(sky);
  expect(cloudy.rain).toBe(0);
  expect(cloudy.wind).toBeGreaterThan(
    weatherBlend({ ...sky, to: { ...to, condition: "Clear" } }).wind,
  );
  expect(weatherBlend({ ...sky, cloudSeconds: 3 }).wind).not.toEqual(cloudy.wind);
});
it("only splashes at consistent wet hard-surface patches", () => {
  const hits = Array.from({ length: 40 }, (_, x) => x).filter((x) =>
    puddleAt(x, 3, "pavement", 0.8),
  );
  expect(hits.length).toBeGreaterThan(0);
  expect(hits.length).toBeLessThan(40);
  for (const x of hits) {
    expect(puddleAt(x, 3, "asphalt", 0.8)).toBe(true);
    expect(puddleAt(x, 3, "grass", 1)).toBe(false);
    expect(puddleAt(x, 3, "concrete", 0)).toBe(false);
  }
});
it("limits tyre spray by proximity, speed, parking and contact surface", () => {
  const car = {
    id: "car",
    x: 0,
    z: 0,
    y: 0,
    heading: 0,
    isPlayer: false,
    throttle: 0,
    braking: 0,
    signedSpeedMps: 10,
  };
  expect(sprayLevel([car], car)).toBe(1);
  expect(sprayLevel([{ ...car, signedSpeedMps: -10 }], car)).toBe(1);
  expect(sprayLevel([{ ...car, x: 50 }], car)).toBe(0);
  expect(sprayLevel([{ ...car, parked: true }], car)).toBe(0);
  expect(sprayLevel([{ ...car, signedSpeedMps: 0 }], car)).toBe(0);
  expect(sprayLevel([{ ...car, front: "grass", rear: "grass" }], car)).toBeLessThan(0.25);
});
