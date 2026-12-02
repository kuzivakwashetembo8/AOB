import {
  SceneLoader, TransformNode, Vector3, type AnimationGroup, type AssetContainer,
  type InstantiatedEntries, type Scene,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import type { CameraBox } from "../camera/third-person-camera-constraints";
import { REESE_AUTOMATIC_FIRE_INTERVAL_MS_001 } from "./reese-automatic-fire-012";
import { createReeseMuzzleSpark010 } from "./reese-muzzle-spark-010";

type Point = { x: number; y: number; z: number };
type Shell = {
  anchor: TransformNode;
  socket: TransformNode;
  idle: AnimationGroup;
  fire: AnimationGroup;
  eye: Vector3;
  active: boolean;
  cooldown: number;
};

// Socket-space tip measured from Caraspace-Weapon.glb's exported barrel.
const muzzle = new Vector3(0, 0.446, 0.587);

function obscures(origin: Point, target: Point, box: CameraBox): boolean {
  let enter = 0;
  let exit = 1;
  for (const [axis, half] of [["x", box.halfX], ["y", box.halfY], ["z", box.halfZ]] as const) {
    const delta = target[axis] - origin[axis];
    const lo = box[axis] - half - origin[axis];
    const hi = box[axis] + half - origin[axis];
    if (Math.abs(delta) < 1e-6) {
      if (lo > 0 || hi < 0) return false;
      continue;
    }
    const a = lo / delta;
    const b = hi / delta;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
    if (enter > exit) return false;
  }
  return true;
}

export function mountNorthHeightsCaraspaceCorners(
  scene: Scene, positions: readonly Point[], blockers: readonly CameraBox[],
) {
  let closed = false;
  const containers: AssetContainer[] = [];
  const instances: InstantiatedEntries[] = [];
  const anchors: TransformNode[] = [];
  const shells: Shell[] = [];
  const lights = createReeseMuzzleSpark010(scene, true);

  const dispose = () => {
    if (closed) return;
    closed = true;
    lights.dispose();
    for (const instance of instances.reverse()) instance.dispose();
    for (const anchor of anchors) anchor.dispose();
    for (const container of containers) container.dispose();
    shells.length = 0;
  };
  const load = async (file: string) => {
    const asset = await SceneLoader.LoadAssetContainerAsync("/GLBs/Characters/", file, scene);
    if (closed) asset.dispose();
    else containers.push(asset);
    return asset;
  };
  void Promise.all([load("Caraspace%20Shells.glb"), load("Caraspace-Weapon.glb")])
    .then(([model, prop]) => {
      if (closed) return;
      for (const [i, point] of positions.entries()) {
        const prefix = "caraspace-hq-" + i + ":";
        const clone = model.instantiateModelsToScene(name => prefix + name, false);
        instances.push(clone);
        const anchor = new TransformNode(prefix + "anchor", scene);
        anchors.push(anchor);
        for (const root of clone.rootNodes) root.parent = anchor;
        for (const mesh of anchor.getChildMeshes()) mesh.isPickable = false;
        const socket = anchor.getChildTransformNodes().find(node => node.name === prefix + "WeaponR");
        const idle = clone.animationGroups.find(group => group.name === prefix + "Rifle idle (low ready)");
        const fire = clone.animationGroups.find(group => group.name === prefix + "Rifle fire (full auto)");
        if (!socket || !idle || !fire) throw Error("Caraspace weapon socket or presentation clips missing");

        const bounds = anchor.getHierarchyBoundingVectors();
        anchor.position.set(point.x, point.y - bounds.min.y, point.z);
        // The socket already inherits the character's glTF handedness transform.
        const weapon = prop.instantiateModelsToScene(name => prefix + name, false);
        instances.push(weapon);
        for (const root of weapon.rootNodes) {
          for (const child of root.getChildren()) child.parent = socket;
          root.setEnabled(false);
        }
        for (const mesh of socket.getChildMeshes()) mesh.isPickable = false;

        idle.start(true);
        shells.push({ anchor, socket, idle, fire, eye: new Vector3(point.x, point.y + 1.55, point.z),
          active: false, cooldown: 0 });
      }
      console.info("[Caraspace] Finch HQ corner encounter ready", { instances: shells.length });
    }).catch(error => {
      if (closed) return;
      dispose();
      console.warn("[Caraspace] Finch HQ corner encounter failed", error);
    });

  return {
    update(player: Point | null, dt: number) {
      if (closed) return;
      lights.update(dt);
      let anyActive = false;
      for (const shell of shells) {
        const target = player ? { x: player.x, y: player.y + 0.5, z: player.z } : null;
        const visible = target !== null && !blockers.some(box => obscures(shell.eye, target, box));
        if (visible !== shell.active) {
          shell.active = visible;
          if (visible) {
            shell.idle.stop();
            shell.fire.start(true);
            shell.cooldown = 0;
          } else {
            shell.fire.stop();
            shell.idle.start(true);
          }
        }
        if (!visible || !player) continue;
        anyActive = true;
        shell.anchor.rotation.y = Math.atan2(player.x - shell.eye.x, player.z - shell.eye.z);
        shell.cooldown -= dt;
        if (shell.cooldown <= 0) {
          const tip = Vector3.TransformCoordinates(muzzle, shell.socket.computeWorldMatrix(true));
          lights.emit(tip, shell.anchor.rotation.y, "m4a1");
          shell.cooldown += REESE_AUTOMATIC_FIRE_INTERVAL_MS_001 / 1000;
        }
      }
      if (!anyActive) lights.clear();
    },
    dispose,
  };
}
