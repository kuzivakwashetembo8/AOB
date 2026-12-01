import { SceneLoader, Ray, TransformNode, Vector3, type AnimationGroup, type AssetContainer, type Scene } from "@babylonjs/core";
import "@babylonjs/loaders/glTF";

const assetFile = "Caraspace%20Shells.glb";
const weaponFile = "Caraspace-Weapon.glb";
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
    return { update() {}, dispose() {} };
  }

  const position = ground;
  let closed = false;
  let container: AssetContainer | undefined;
  let weapon: AssetContainer | undefined;
  let idle: AnimationGroup | undefined;
  let aim: AnimationGroup | undefined;
  let active = false;
  const idleYaw = yaw + Math.PI;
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
    const clip = (name: string) => asset.animationGroups.find(group => group.name.toLowerCase() === name);
    idle = clip("idle");
    for (const group of asset.animationGroups) group.stop();
    const bounds = anchor.getHierarchyBoundingVectors();
    anchor.position.copyFrom(position);
    anchor.position.y -= bounds.min.y;
    anchor.rotation.y = idleYaw;
    idle?.start(true);
    console.info("[Caraspace] North Heights placement ready", {
      instances: 1, x: position.x, y: position.y, z: position.z, idle: idle?.name ?? "bind pose",
    });
    const socket = asset.transformNodes.find(node => node.name === "WeaponR");
    if (!socket) {
      console.warn("[Caraspace] WeaponR socket missing");
      return;
    }
    void SceneLoader.LoadAssetContainerAsync("/GLBs/Characters/", weaponFile, scene).then(prop => {
      if (closed) {
        prop.dispose();
        return;
      }
      weapon = prop;
      prop.addAllToScene();
      // The character already owns the glTF coordinate conversion. Preserve the
      // prop's socket-local coordinates by skipping its synthetic loader root.
      for (const root of prop.rootNodes) {
        for (const child of root.getChildren()) child.parent = socket;
        root.setEnabled(false);
      }
      for (const mesh of prop.meshes) mesh.isPickable = false;
      const ready = clip("rifle idle (low ready)");
      if (ready) {
        idle?.stop();
        idle = ready;
        idle.start(true);
      }
      aim = clip("rifle aim idle");
      console.info("[Caraspace] Cosmetic prop attached", { socket: socket.name, aim: aim?.name });
    }).catch(error => {
      weapon?.dispose();
      weapon = undefined;
      if (!closed) console.warn("[Caraspace] Cosmetic prop load failed", error);
    });
  }).catch(error => {
    if (closed) return;
    container?.dispose();
    anchor.dispose();
    console.warn("[Caraspace] North Heights asset load failed", error);
  });
  return {
    update(player: { x: number; y: number; z: number } | null) {
      if (!aim) return;
      const x = player ? player.x - position.x : 0;
      const z = player ? player.z - position.z : 0;
      const dy = player ? player.y - (position.y + 0.92) : 0;
      const radius = active ? 5.5 : 5;
      const near = !!player && x * x + z * z + dy * dy <= radius * radius;
      if (near !== active) {
        active = near;
        if (active) {
          idle?.stop();
          aim.start(true);
        } else {
          aim.stop();
          idle?.start(true);
          anchor.rotation.y = idleYaw;
        }
      }
      if (active && x * x + z * z > 0.0001) anchor.rotation.y = Math.atan2(x, z);
    },
    dispose() {
      closed = true;
      weapon?.dispose();
      container?.dispose();
      anchor.dispose();
    },
  };
}
