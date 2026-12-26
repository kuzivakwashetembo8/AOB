import { expect, it } from "vitest";
import {
  StreetReactions,
  streetTarget,
  grounded,
  type Cue,
} from "@/game/experiments/pedestrian-reactions";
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
it("interrupts a conversation and retires a fallen pedestrian after a full minute on the ground", () => {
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
  tick(1195);
  expect(a.state).toBe("walk");
  expect(a.reaction?.pose).toBe("Death (fall backward)");
  tick(2);
  expect(a.state).toBe("inside");
  reaction.danger(sim, [b], {x:0,z:-10}, b.id);
  expect(b.reaction?.pose).toBe("Death (fall forward)");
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

it("greets the nearest clear pedestrian even during the spontaneous cooldown", () => {
  const { a, b, reaction, sounds } = street(),
    player = { x: 0, z: 2 };
  expect(streetTarget([a, b], player, () => true)).toBe(b);
  expect(streetTarget([a, b], player, (p) => p !== b)).toBe(a);
  expect(streetTarget([a, b], player, () => false)).toBeUndefined();
  expect(streetTarget([a, b], { x: 0, z: 5 }, () => true)).toBeUndefined();
  reaction.greet(b, player);
  expect(streetTarget([b], player, () => true)).toBeUndefined();
  reaction.tick([b], player, 1.7);
  reaction.greet(b, player);
  expect(sounds).toEqual(["greet", "greet"]);
  expect(b.reaction?.pose).toEqual("Wave");
});
it("limits punches to visible forward targets within reach", () => {
  const { a, b } = street();
  expect(streetTarget([b], a, () => true, 0)).toBe(b);
  expect(streetTarget([b], a, () => true, Math.PI)).toBeUndefined();
  expect(streetTarget([b], a, () => false, 0)).toBeUndefined();
  b.z = 2;
  expect(streetTarget([b], a, () => true, 0)).toBeUndefined();
});
it.each(["counter", "insult", "question", "flee"])("responds to a punch with %s", (answer) => {
  const { sim, a, b, sounds } = street();
  const index = ["counter", "insult", "question", "flee"].indexOf(answer);
  const reactions = new StreetReactions(
    (_, cue) => sounds.push(cue),
    () => index * 0.25,
  );
  reactions.punch(sim, b, a);
  expect(b.reaction?.pose).toBe("Hit reaction");
  let strikes = 0;
  for (let i = 0; i < 18; i++)
    reactions.tick(
      [b],
      a,
      0.05,
      () => true,
      () => strikes++,
    );
  expect(strikes).toBe(index === 0 ? 1 : 0);
  if (index === 0) expect(b.reaction?.pose).toBe("Punch");
  else if (index === 3) expect(b.reaction?.panic).toBeGreaterThan(0);
  else expect(sounds).toEqual(["pain", answer]);
});
it("lets Reese evade a counterpunch and interrupts retaliation on gunfire", () => {
  const { reaction, sim, a, b } = street();
  reaction.punch(sim, b, a);
  reaction.tick([b], a, 0.5);
  reaction.tick(
    [b],
    { x: 4, z: 0 },
    0.3,
    () => true,
    () => {
      throw Error("out of range");
    },
  );
  reaction.punch(sim, b, a);
  reaction.tick([b], a, 0.5);
  reaction.danger(sim, [b], a, b.id);
  reaction.tick(
    [b],
    a,
    0.3,
    () => true,
    () => {
      throw Error("already down");
    },
  );
  expect(grounded(b)).toBe(true);
});
