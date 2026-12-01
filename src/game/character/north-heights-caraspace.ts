import { SceneLoader, Ray, TransformNode, Vector3, type AssetContainer, type Scene } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

const assetFile = "Caraspace%20Shells.glb";
const pavement = new Set(["nh003-road:pavement", "nh008-block:concrete", "nh008-block:grass"]);

export function mountNorthHeightsCaraspace(scene: Scene, spawn: { x: number; y: number; z: number }, yaw: number) {
  const forward = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const right = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const origin = new Vector3(spawn.x, spawn.y + 1, spawn.z);
  const offsets = [[3.5, 1.5], [3.5, -1.5], [2.4, 1.2], [2.4, -1.2], [4.5, 2], [4.5, -2]] as const;
  let ground: Vector3 | null = null;
  for (const surfaces of [pavement, new Set(["nh-ridge-terrain"])]) {
    for (const [ahead, across] of offsets) {
      const candidate = origin.add(forward.scale(ahead)).add(right.scale(across));
      const ray = new Ray(candidate, Vector3.Down(), 4);
      const hit = scene.pickWithRay(ray, mesh => surfaces.has(mesh.name) || mesh.name === "nh003-road:asphalt");
      if (hit?.pickedPoint && hit.pickedMesh && surfaces.has(hit.pickedMesh.name) &&
          Math.abs(hit.pickedPoint.y - (spawn.y - 0.92)) < 0.55) {
        ground = hit.pickedPoint;
        break;
      }
    }
    if (ground) break;
  }
  if (!ground) {
    console.warn("[Caraspace] No nearby walkable placement at Reese's spawn");
    return { dispose() {} };
  }

  const position = ground;
  let closed = false;
  let container: AssetContainer | undefined;
  const anchor = new TransformNode("north-heights-caraspace", scene);
  void SceneLoader.LoadAssetContainerAsync("/GLBs/Characters/", assetFile, scene).then(asset => {
    if (closed) {
      asset.dispose();
      return;
    }
    container = asset;
    for (const root of asset.rootNodes) root.parent = anchor;
    asset.addAllToScene();
    for (const mesh of asset.meshes) mesh.isPickable = false;
    const idle = asset.animationGroups.find(group => group.name.toLowerCase() === "idle");
    for (const group of asset.animationGroups) group.stop();
    const bounds = anchor.getHierarchyBoundingVectors();
    anchor.position.copyFrom(position);
    anchor.position.y -= bounds.min.y;
    anchor.rotation.y = yaw + Math.PI;
    idle?.start(true);
    console.info("[Caraspace] North Heights placement ready", {
      instances: 1, x: position.x, y: position.y, z: position.z, idle: idle?.name ?? "bind pose",
    });
  }).catch(error => {
    if (closed) return;
    container?.dispose();
    anchor.dispose();
    console.warn("[Caraspace] North Heights asset load failed", error);
  });
  return {
    dispose() {
      closed = true;
      container?.dispose();
      anchor.dispose();
    },
  };
}
