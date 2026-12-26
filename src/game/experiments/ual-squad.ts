import {
  AnimationGroup,
  AssetContainer,
  Color3,
  MeshBuilder,
  Scene,
  SceneLoader,
  StandardMaterial,
  TransformNode,
  Vector3,
} from "@babylonjs/core";
import { FallenSoldiers } from "./fallen-soldiers";
import { Invasion, type District, type Point, type Gun, type Unit } from "./ual-invasion";

function rig(
  scene: Scene,
  asset: AssetContainer,
  clips: AnimationGroup[],
  slot: number,
  material: StandardMaterial,
) {
  const model = asset.instantiateModelsToScene((n) => n, false, { doNotInstantiate: true });
  const body = new TransformNode("ual-invader-" + slot, scene);
  for (const node of model.rootNodes) node.parent = body;
  const nodes = new Map(body.getChildTransformNodes().map((n) => [n.name, n]));
  const mount = nodes.get("WeaponMount");
  for (const mesh of body.getChildMeshes()) mesh.isPickable = false;
  const bind = (name: string, legs = false) => {
    const source = clips.find((g) => g.name === name)!;
    const result = new AnimationGroup("ual-" + name, scene);
    for (const t of source.targetedAnimations) {
      const node = nodes.get(t.target.name);
      if (node && (!legs || /^(thigh|calf|foot|ball)_/.test(node.name)))
        result.addTargetedAnimation(t.animation, node);
    }
    model.animationGroups.push(result);
    return result;
  };
  const find = (pattern: RegExp) => model.animationGroups.find((g) => pattern.test(g.name));
  const back = bind("Death01"), front = bind("death_forward"),
    aim = find(/^(rifle_aim|Pistol_Aim_Neutral)$/)!;

  const scout = slot === 4;
  // A 1.40 m crouch becomes 1.85 m. The flying pose already stands tall.
  body.scaling.setAll(scout ? 1 : 1.32);
  const pistol = aim.name === "Pistol_Aim_Neutral";
  const lower = /^(root$|pelvis$|thigh_|calf_|foot_|ball_)/;
  function crouch(name: string) {
    const group = find(new RegExp("^" + name + "$"));
    if (group) return group;
    // P-19 ships without crouch clips. Reuse the same skeleton's lower body.
    const result = new AnimationGroup("ual-" + name, scene);
    for (const t of clips.find((g) => g.name === name)!.targetedAnimations) {
      const node = nodes.get(t.target.name);
      if (node && lower.test(node.name)) result.addTargetedAnimation(t.animation, node);
    }
    model.animationGroups.push(result);
    return result;
  }
  const hold = scout ? aim : crouch("rifle_crouch_aim");
  const walk = scout ? aim : crouch("rifle_crouch_walk");
  const legs = scout ? bind("flyIdle", true) : null;
  if (pistol && mount) {
    // Pistol clips key the mount in scene space. Preserve its authored grip as
    // the borrowed crouch moves the pelvis and right hand below standing height.
    const hand = nodes.get("hand_r")!;
    aim.start(false);
    aim.goToFrame(aim.from);
    hand.computeWorldMatrix(true);
    mount.computeWorldMatrix(true);
    mount.setParent(hand);
    aim.stop();
    for (const t of [...aim.targetedAnimations])
      if (t.target === mount) aim.removeTargetedAnimation(t.animation);
  }
  if (scout || pistol) {
    for (const t of [...aim.targetedAnimations]) {
      if (scout ? /^(thigh|calf|foot|ball)_/.test(t.target.name) : lower.test(t.target.name))
        aim.removeTargetedAnimation(t.animation);
    }
  }
  const bolt = MeshBuilder.CreateBox(
    "ual-tracer",
    { width: 0.023, height: 0.023, depth: 1 },
    scene,
  );
  bolt.isPickable = false;
  bolt.material = material;
  bolt.setEnabled(false);
  let current: AnimationGroup | undefined;
  let shot = 0;
  return {
    body,
    shoot(u: Unit, p: Point) {
      const from = new Vector3(u.x, u.y + 0.14, u.z),
        to = new Vector3(p.x, p.y + 0.12, p.z);
      const dir = to.subtract(from).normalize();
      from.addInPlace(dir.scale(body.scaling.x * (u.gun === "p19" ? 0.38 : 0.8)));
      from.x += dir.z * 0.09;
      from.z -= dir.x * 0.09;
      bolt.position.copyFrom(Vector3.Center(from, to));
      bolt.scaling.z = Vector3.Distance(from, to);
      bolt.lookAt(to);
      shot = 0.085;
    },
    update(u: Unit, p: Point, dt: number) {
      shot -= dt;
      bolt.setEnabled(shot > 0 && u.hp > 0);
      body.setEnabled(u.hp > 0 || !!u.landing);
      if (!body.isEnabled()) return;
      const target = u.aim ?? p;
      const x = target.x - u.x,
        z = target.z - u.z;
      if (u.hp) body.rotation.y = Math.atan2(x, z);
      const death = u.landing === "front" ? front : back;
      const next = !u.hp ? death : u.stride ? walk : hold;
      const weight =
        Math.hypot(u.x - body.position.x, u.z - body.position.z) > 5 ||
        !current ||
        ((current === back || current === front) && u.hp)
          ? 1
          : Math.min(1, dt * 19);
      body.position.x += (u.x - body.position.x) * weight;
      body.position.z += (u.z - body.position.z) * weight;
      body.position.y += (u.y - (u.hp ? 1.04 : 0.875) - body.position.y) * weight;
      if (next !== current) {
        current?.stop();
        current = next;
        mount?.setEnabled(!scout && next !== death);
        if (pistol) {
          if (next === death) aim.stop();
          else if (!aim.isPlaying) aim.start(true);
        }
        next.start(next !== death);
        if (next === death) next.pause();
      }
      if (next === death) {
        death.goToFrame(death.from + (death.to - death.from) * Math.min(1, (2-u.fall)/1.9));
      }
      if (legs) {
        const on = u.hp > 0 && (u.air > 0 || u.stride > 0);
        if (on && !legs.isPlaying) legs.start(true);
        if (!on && legs.isPlaying) {
          legs.goToFrame(legs.from);
          legs.stop();
        }
      }
    },
    dispose() {
      model.dispose();
      body.dispose();
      bolt.dispose();
    },
  };
}

export async function loadSquad(
  scene: Scene,
  clips: AnimationGroup[],
  world: District,
  player: () => Point,
  sound: (gun: Gun | "hit", distance: number) => void,
  cancelled: () => boolean,
) {
  const fallen = new FallenSoldiers();
  const pool = new Map<Gun, AssetContainer>();
  const rigs: ReturnType<typeof rig>[] = [];
  const tracer = new StandardMaterial("ual-pulse", scene);
  tracer.disableLighting = true;
  tracer.emissiveColor = new Color3(1, 0.39, 0.12);
  const dispose = () => {
    fallen.dispose();
    rigs.forEach((r) => r.dispose());
    pool.forEach((a) => a.dispose());
    tracer.dispose();
  };
  try {
    const regular: Gun[] = ["m4a1", "mpx9", "p19"];
    regular.splice(Math.floor(Math.random() * 3), 1);
    // Sequential decoding bounds peak memory. Four Vespers use a single mesh source.
    for (const gun of ["vesper" as const, ...regular]) {
      const asset = await SceneLoader.LoadAssetContainerAsync(
        "/GLBs/Characters/Soldiers/",
        "soldier-" + gun + ".glb",
        scene,
      );
      pool.set(gun, asset);
      if (cancelled()) {
        dispose();
        return;
      }
      for (const group of [...asset.animationGroups]) {
        if (!/^(rifle_(aim|crouch_aim|crouch_walk)|Pistol_Aim_Neutral)$/.test(group.name)) {
          asset.animationGroups.splice(asset.animationGroups.indexOf(group), 1);
          group.dispose();
        }
      }
    }
    const game = new Invasion(world, player(), regular, (u, p) => {
      rigs[u.slot]!.shoot(u, p);
      sound(u.gun, Math.hypot(p.x - u.x, p.z - u.z));
    }, u => {
      fallen.add(rigs[u.slot]!.body, u.landing!, world.ground(u.x, u.z));
    });
    for (const u of game.units)
      rigs.push(
        rig(
          scene,
          pool.get(u.gun)!,
          [...pool.get("vesper")!.animationGroups, ...clips],
          u.slot,
          tracer,
        ),
      );
    return {
      game,
      dispose,
      targets() {
        return game.units
          .filter((u) => u.hp)
          .map((u) => {
            const { x, y, z } = rigs[u.slot]!.body.position;
            return { id: u.id, x, y: y + 0.93, z, soldier: true };
          });
      },
      update(dt: number) {
        const p = player();
        fallen.update(dt);
        game.update(dt, p);
        for (const u of game.units) rigs[u.slot]!.update(u, p, dt);
      },
    };
  } catch (e) {
    dispose();
    throw e;
  }
}
