import { it, expect, vi } from "vitest";
import {
  AssetContainer,
  DynamicTexture,
  MeshBuilder,
  NullEngine,
  PBRMaterial,
  Scene,
} from "@babylonjs/core";
import { instantiateFleetVehicle, disposeFleetSource } from "@/game/vehicles/cybertruck-glb";
import { fleetVehicle } from "@/game/vehicles/nh-fleet-vehicles";

it("shares the uploaded BMW reflection across all paints without retaining blank clones", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const canvas = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue({} as CanvasRenderingContext2D);
  try {
    const bmw = fleetVehicle("bmw")!;
    const source = new AssetContainer(scene);
    const body = MeshBuilder.CreateBox("bonnet", {}, scene);
    const paint = new PBRMaterial("Mesheszx1Mtl", scene);
    const sky = new DynamicTexture("fleet:sky-reflection", { width: 128, height: 64 }, scene);
    paint.reflectionTexture = sky;
    body.material = paint;
    source.meshes.push(body);
    source.materials.push(paint);
    source.textures.push(sky);
    source.removeAllFromScene();
    const released = vi.spyOn(sky, "dispose");
    const count = scene.textures.length;
    for (const color of bmw.paints) {
      const view = instantiateFleetVehicle(scene, source, "test", bmw, color, true);
      const variant = view.anchor.getChildMeshes()[0]!.material as PBRMaterial;
      expect(variant.reflectionTexture).toBe(sky);
      expect(variant === paint).toBe(color === "source");
      view.dispose();
      expect(scene.textures.length).toBe(count);
      expect(released).not.toHaveBeenCalled();
    }
    disposeFleetSource(source);
    expect(released).toHaveBeenCalledTimes(1);
  } finally {
    canvas.mockRestore();
    scene.dispose();
    engine.dispose();
  }
});
