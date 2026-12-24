import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { NullEngine, Scene, TransformNode, Vector3 } from "@babylonjs/core";
import { useTrafficShell, createTrafficShell, unpackShell } from "../game/vehicles/traffic-shell";
import { FLEET_VEHICLES } from "../game/vehicles/nh-fleet-vehicles";

it("keeps nearby and mission cars detailed and prevents rapid swaps at the boundary", () => {
  expect(useTrafficShell(25, false, false)).toBe(true);
  expect(useTrafficShell(21, true, false)).toBe(true);
  expect(useTrafficShell(21, false, false)).toBe(false);
  expect(useTrafficShell(19, true, false)).toBe(false);
  expect(useTrafficShell(100, true, true)).toBe(false);
});
it("rejects truncated traffic geometry", () =>
  expect(() => unpackShell(new ArrayBuffer(16), "source")).toThrow());
const dir = "public/GLBs/PerformanceFleet/";
describe.skipIf(!existsSync(dir + "manifest.json"))("mobile traffic shells", () => {
  it("builds a single draw mesh per car with source coordinates and independent visibility", () => {
    const engine = new NullEngine(),
      scene = new Scene(engine);
    try {
      const manifest = JSON.parse(readFileSync(dir + "manifest.json", "utf8"));
      for (const model of FLEET_VEHICLES) {
        const row = manifest.models.find((r: { id: string }) => r.id === model.id);
        const buffer = Uint8Array.from(readFileSync(dir + row.shell.file)).buffer;
        const root = new TransformNode("glb", scene);
        root.parent = new TransformNode("fit", scene);
        root.scaling.z = -1;
        root.rotation.y = Math.PI;
        const mesh = createTrafficShell(buffer, "source", root);
        expect(mesh.getTotalIndices()).toBe(row.shell.triangles * 3);
        expect(row.shell.triangles).toBeLessThan(12000);
        expect(mesh.subMeshes).toHaveLength(1);
        expect(mesh.isEnabled()).toBe(false);
        root.setEnabled(false);
        mesh.setEnabled(true);
        expect(mesh.isEnabled()).toBe(true);
        expect(mesh.computeWorldMatrix(true).equalsWithEpsilon(root.computeWorldMatrix(true))).toBe(
          true,
        );
        const size = mesh.getBoundingInfo().boundingBox.extendSize.scale(2 * model.sourceScale);
        expect(Vector3.Distance(size, Vector3.Zero())).toBeGreaterThan(model.length * 0.9);
        expect(Math.max(size.x, size.z)).toBeCloseTo(model.length, 0);
        expect(size.y).toBeCloseTo(model.height, 0);
      }
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
