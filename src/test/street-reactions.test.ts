import { expect, it } from "vitest";
import { StreetReactions, grounded, type Cue } from "@/game/experiments/pedestrian-reactions";
import {
  NorthHeightsPedestrianSimulator001,
  type PedAgent001,
} from "@/game/experiments/north-heights-pedestrian-simulator-001";
import { MeridianPhysics } from "@/game/physics/rapier-world";

function street() {
  const sim = new NorthHeightsPedestrianSimulator001([], [], true);
  const sounds: Cue[] = [];
  const reaction = new StreetReactions(
    (_, cue) => sounds.push(cue),
    () => 0,
  );
  const person = (id: number, z: number) =>
    ({
      id: String(id),
      appearanceId: id,
      heading: 0,
      x: 0,
      z,
      state: "walk",
      route: [] as string[],
      segment: 0,
    }) as PedAgent001;
  const a = person(1, 0),
    b = person(2, 1);
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) reaction.tick([a, b], null, 0.05);
  };
  return { sim, sounds, reaction, a, b, tick };
}
it("interrupts a conversation and holds a direct hit down before recovery", () => {
  const { sim, sounds, reaction, a, b, tick } = street();
  tick(62);
  reaction.tick([a, b], { x: 9, z: 0 }, 0.05);
  expect(sounds).toEqual(["ask"]);
  reaction.danger(sim, [a, b], { x: 0, z: 5 }, a.id);
  tick(40);
  expect(sounds).toEqual(["ask", "quiet", "pain", "quiet", "alarm", "fall"]);
  expect(grounded(a)).toBe(true);
  expect(grounded(b)).toBe(false);
  expect(b.reaction?.panic).toBeGreaterThan(0);
  tick(73);
  expect(a.reaction?.pose).toBe("Get up (from back)");
  tick(44);
  expect(grounded(a)).toBe(false);
  expect(a.reaction?.panic).toBeGreaterThan(0);
});
it("greets on approach, objects to obstruction and limits repeated reactions", () => {
  const { reaction, sounds, a, b } = street();
  reaction.tick([a], { x: 0, z: 3 }, 0.05);
  expect(a.reaction?.pose).toBe("Wave");
  for (let i = 0; i < 90; i++) reaction.tick([b], { x: 0, z: 2 }, 0.05);
  expect(sounds).toEqual(["hello", "blocked"]);
});
it("checks displayed targets beyond the physics bubble, including occlusion and misses", async () => {
  const world = await MeridianPhysics.create();
  try {
    const eye = { x: 0, y: 1.45, z: 0 },
      dir = { x: 0, y: 0, z: 1 };
    const people = [
      { id: "far", x: 0, y: 0.92, z: 25 },
      { id: "near", x: 0, y: 0.92, z: 12 },
    ];
    expect(world.soundContact(eye, dir, people)?.personId).toBe("near");
    expect(world.soundContact({ ...eye, x: 1 }, dir, people)).toBeNull();
    world.addStaticBox({ x: 0, y: 1, z: 7 }, { x: 1, y: 1, z: 1 });
    world.commitStaticCollisionTopology();
    expect(world.soundContact(eye, dir, people)?.personId).toBeUndefined();
    const local = [{ id: "local", x: 0, y: 0.92, z: 4 }];
    world.syncNearbyPedestrians(local);
    expect(world.soundContact(eye, dir, local)?.personId).toBe("local");
  } finally {
    world.destroy();
  }
});
