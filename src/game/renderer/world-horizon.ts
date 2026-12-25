import {
  MaterialPluginBase,
  PBRBaseMaterial,
  StandardMaterial,
  RegisterMaterialPlugin,
  UnregisterMaterialPlugin,
  type AbstractEngine,
  type Color3,
  type Material,
  type Scene,
  type SubMesh,
  type UniformBuffer,
} from "@babylonjs/core";
import { buildingRadius, type BuildingRange } from "./building-range";

// The block window shifts 3 m after crossing a street. Leave a further
// metre of margin so an unseen block can never enter the circle early.
export function worldRadius(range: BuildingRange) {
  return buildingRadius(range) * 64 - 4;
}

type Boundary = { x: number; z: number; radius: number; color: Color3 };
let sequence = 0;

// Clip in world XZ after skinning and instancing. A mesh-level test alone
// cannot handle the continuous road, pavement and terrain batches.
class HorizonPlugin extends MaterialPluginBase {
  constructor(
    material: Material,
    private readonly boundary: Boundary,
  ) {
    super(material, "NHWorldHorizon", 210);
    this.doNotSerialize = true;
    this.registerForExtraEvents = true;
    this._enable(true);
  }
  override getClassName() {
    return "NHWorldHorizon";
  }
  override getUniforms() {
    return { externalUniforms: ["nhCircle", "nhSky"] };
  }
  override hardBindForSubMesh(
    _buffer: UniformBuffer,
    _scene: Scene,
    _engine: AbstractEngine,
    subMesh: SubMesh,
  ) {
    const effect = subMesh.effect;
    if (!effect) return;
    const { x, z, radius, color } = this.boundary;
    effect.setFloat4("nhCircle", x, z, radius * radius, (radius * 0.68) ** 2);
    effect.setColor3("nhSky", color);
  }
  override getCustomCode(type: string) {
    if (type !== "fragment") return null;
    const rgb = this._material instanceof PBRBaseMaterial ? "finalColor.rgb" : "color.rgb";
    return {
      CUSTOM_FRAGMENT_DEFINITIONS: "uniform vec4 nhCircle; uniform vec3 nhSky;",
      CUSTOM_FRAGMENT_MAIN_BEGIN: `
        vec2 nhOffset = vPositionW.xz - nhCircle.xy;
        float nhDist2 = dot(nhOffset, nhOffset);
        if (nhDist2 >= nhCircle.z) discard;
      `,
      CUSTOM_FRAGMENT_BEFORE_FRAGCOLOR: `
        float nhFade = smoothstep(nhCircle.w, nhCircle.z, nhDist2);
        ${rgb} = mix(${rgb}, nhSky, nhFade);
      `,
    };
  }
}

export function createWorldHorizon(scene: Scene, color: Color3, spawn: { x: number; z: number }) {
  const state: Boundary = { x: spawn.x, z: spawn.z, radius: worldRadius("Near"), color };
  const key = "NHWorldHorizon" + ++sequence;
  RegisterMaterialPlugin(key, (material) => {
    if (
      material.getScene() !== scene ||
      !(material instanceof StandardMaterial || material instanceof PBRBaseMaterial)
    )
      return null;
    // Clouds are created again when weather changes. Leave the actual
    // sky, stars and weather layers visible behind discarded fragments.
    if (
      material.name === "nh002-meridian-sky" ||
      material.name === "nh002-meridian-stars" ||
      material.name.startsWith("nh022-cloud-material-")
    )
      return null;
    return new HorizonPlugin(material, state);
  });
  scene.onDisposeObservable.addOnce(() => UnregisterMaterialPlugin(key));
  return {
    update(point: { x: number; z: number }, range: BuildingRange) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.z)) return;
      state.x = point.x;
      state.z = point.z;
      state.radius = worldRadius(range);
    },
    get radius() {
      return state.radius;
    },
    // Cover the 8 m movement gate and the outer branches/lamp arms.
    instanceRadius: () => state.radius + 16,
  };
}
