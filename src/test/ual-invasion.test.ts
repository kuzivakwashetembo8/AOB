import { describe, expect, it, vi } from "vitest";
import { Invasion, type Point } from "../game/experiments/ual-invasion";

const start = { x: 64, y: 1, z: -64 };
const create = (fire = vi.fn(), visible = true, landed = vi.fn()) =>
  new Invasion(
    {
      ground: () => 0,
      clear: () => true,
      visible: () => visible,
    },
    start,
    ["m4a1", "p19"],
    fire,
    landed,
  );
function advance(game: Invasion, seconds: number, p: Point = start) {
  for (let i = 0; i < seconds * 20; i++) game.update(0.05, p);
}

describe("UAL invasion", () => {
  it("covers all four exits, then abandons posts and keeps a single unarmed scout", () => {
    const g = create();
    expect(g.units.map((u) => u.gun).filter((x) => x === "vesper")).toHaveLength(4);
    const directions = g.units
      .slice(0, 4)
      .map((u) => Math.round((Math.atan2(u.x - start.x, u.z - start.z) * 2) / Math.PI));
    expect(directions.map((d) => (d + 4) % 4)).toEqual([0, 1, 2, 3]);
    for (let i = 0; i < 30; i++) g.update(0.05, { ...start, x: start.x + i * 0.25 });
    expect(g.units.map((u) => u.role)).toEqual([
      "flank",
      "intercept",
      "flank",
      "chase",
      "chase",
      "intercept",
    ]);
    const first = g.units[4]!;
    g.hit(first.id, "p19");
    advance(g, 0.25);
    expect(first.y).toBeLessThan(4);
    expect(g.units[5]!.role).toBe("chase");
    expect(g.units.filter((u) => u.air && u.hp)).toHaveLength(0);
    advance(g, 2);
    expect(g.units.filter((u) => u.air)).toHaveLength(1);
  });
  it("hands off both final poses exactly once before reusing combat slots", () => {
    const poses: string[] = [];
    const game = create(vi.fn(), true, vi.fn(unit => { poses.push(unit.landing); }));
    for (const slot of [0, 4]) {
      const unit = game.units[slot]!;
      expect(game.hit(unit.id, "p19")?.hp).toBe(0);
      expect(game.hit(unit.id, "p19")).toBeUndefined();
    }
    advance(game, 1.9);
    expect(poses).toEqual([]);
    advance(game, 3);
    expect(poses).toEqual(["back", "front"]);
    expect(game.units.filter(u => u.hp)).toHaveLength(6);
  });
  it("only damages the struck unit and counts it once, with no 101st spawn", () => {
    const g = create();
    expect(g.hit("civilian", "mpx9")).toBeUndefined();
    for (let i = 0; i < 100; i++) {
      const target = g.units.find((u) => u.hp)!;
      expect(target.hp).toBe(1);
      expect(g.kills).toBe(i);
      g.hit(target.id, i % 2 ? "mpx9" : "m4a1");
      expect(target.hp).toBe(0);
      expect(g.hit(target.id, "m4a1")).toBeUndefined();
      expect(g.kills).toBe(i + 1);
      advance(g, 2.1);
      expect(g.units.filter((u) => u.hp)).toHaveLength(Math.min(6, 99 - i));
    }
    expect(g.issued).toBe(100);
  });
  it("fires only across open sight lines and leaves Reese intact", () => {
    const fire = vi.fn(),
      p = { ...start };
    advance(create(fire, false), 5, p);
    expect(fire).not.toHaveBeenCalled();
    advance(create(fire), 5, p);
    expect(fire).toHaveBeenCalled();
    expect(fire.mock.calls.every(([unit]) => unit.air === 0)).toBe(true);
    expect(p).toEqual(start);
  });
});
