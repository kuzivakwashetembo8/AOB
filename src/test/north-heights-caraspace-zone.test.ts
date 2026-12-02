import { NullEngine, Scene } from "@babylonjs/core";
import { expect, it, vi } from "vitest";
import { CARASPACE_ZONE, caraspaceHqCorners, isInsideCaraspaceZone } from "../game/experiments/north-heights-caraspace-zone";
import { FINCH_START_005 } from "../game/experiments/north-heights-finch-intro-005";
import { createNorthHeightsWalk005, northHeightsBuildingCollision005 } from "../game/experiments/north-heights-physics-005";
import { buildNorthHeightsReconstruction } from "../game/experiments/north-heights-reconstruction-001";

it("places Reese outside the lockdown with a walkable crossing into it", async () => {
  const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    createLinearGradient: () => ({ addColorStop() {} }),
    fillRect() {},
  } as unknown as CanvasRenderingContext2D);
  const engine = new NullEngine();
  const scene = new Scene(engine);
  let walk: Awaited<ReturnType<typeof createNorthHeightsWalk005>> | undefined;
  try {
    const world = buildNorthHeightsReconstruction(scene, true);
    const buildings = northHeightsBuildingCollision005(world.lotSpecs);
    const hq = buildings.find(box => box.id === "NH-04-06-L2");
    expect(hq).toBeDefined();
    const corners = caraspaceHqCorners(hq!);
    expect(corners).toHaveLength(4);
    for (const corner of corners) {
      expect(isInsideCaraspaceZone(corner)).toBe(true);
      expect(buildings.some(box =>
        Math.abs(corner.x - box.position.x) <= box.halfExtents.x &&
        Math.abs(corner.z - box.position.z) <= box.halfExtents.z)).toBe(false);
    }
    walk = await createNorthHeightsWalk005(scene, world.lotSpecs, CARASPACE_ZONE.spawn);
    expect(isInsideCaraspaceZone(FINCH_START_005.spawn)).toBe(true);
    expect(isInsideCaraspaceZone(CARASPACE_ZONE.entrance)).toBe(true);
    expect(isInsideCaraspaceZone(walk.physics.playerPosition())).toBe(false);
    let grounded = false;
    for (let frame = 0; frame < 60; frame++) {
      grounded = walk.step({ x: 0, z: 0, speed: 0, dt: 1 / 60, jump: false }).grounded;
    }
    expect(grounded).toBe(true);
    for (let frame = 0; frame < 385; frame++) {
      walk.step({ x: 0, z: -1, speed: 4, dt: 1 / 60, jump: false });
    }
    expect(isInsideCaraspaceZone(walk.physics.playerPosition())).toBe(true);
    walk.reset(CARASPACE_ZONE.spawn.x, CARASPACE_ZONE.spawn.z);
    expect(isInsideCaraspaceZone(walk.physics.playerPosition())).toBe(false);
  } finally {
    walk?.dispose();
    scene.dispose();
    engine.dispose();
    canvas.mockRestore();
  }
}, 30000);
