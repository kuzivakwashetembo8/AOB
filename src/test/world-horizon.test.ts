import { describe, expect, it, vi } from "vitest";
import {
  NullEngine,
  Scene,
  Color3,
  StandardMaterial,
  PBRMaterial,
  type SubMesh,
  type UniformBuffer,
} from "@babylonjs/core";
import { createWorldHorizon, worldRadius } from "../game/renderer/world-horizon";

describe("North Heights world horizon", () => {
  it("keeps the fade inside the detailed block window", () => {
    expect([worldRadius("Near"), worldRadius("Extended"), worldRadius("Far")]).toEqual([
      60, 124, 188,
    ]);
  });
  it("shares the moving boundary across road and vehicle materials and leaves the sky alone", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      const color = new Color3(0.2, 0.4, 0.8);
      const horizon = createWorldHorizon(scene, color, { x: 0, z: 0 });
      const plugin = (mat: StandardMaterial | PBRMaterial) =>
        mat.pluginManager?.getPlugin("NHWorldHorizon");
      expect(plugin(new StandardMaterial("nh022-cloud-material-1", scene))).toBeFalsy();
      expect(plugin(new StandardMaterial("road", new Scene(engine)))).toBeFalsy();
      const materials = [new StandardMaterial("road", scene), new PBRMaterial("vehicle", scene)];
      const effect = { setFloat4: vi.fn(), setColor3: vi.fn() };
      for (const mat of materials) {
        const bind = () =>
          plugin(mat)!.hardBindForSubMesh({} as UniformBuffer, scene, engine, {
            effect,
          } as unknown as SubMesh);
        horizon.update({ x: 0, z: 0 }, "Near");
        bind();
        expect(effect.setFloat4).toHaveBeenLastCalledWith("nhCircle", 0, 0, 3600, (60 * 0.68) ** 2);
        horizon.update({ x: -14, z: 67 }, "Far");
        bind();
        expect(effect.setFloat4).toHaveBeenLastCalledWith(
          "nhCircle",
          -14,
          67,
          188 ** 2,
          (188 * 0.68) ** 2,
        );
        expect(effect.setColor3).toHaveBeenLastCalledWith("nhSky", color);
      }
    } finally {
      engine.dispose();
    }
  });
});
