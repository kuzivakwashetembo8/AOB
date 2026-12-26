import { Matrix, Mesh, Quaternion, TransformNode, Vector3, VertexBuffer } from "@babylonjs/core";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";
import { quota, type Point } from "./ual-invasion";

// One shared batch per pose and detail level. All matrices are local to
// the district, so there is no per-casualty scene node or skeleton.
class Batch {
  readonly matrices = new Float32Array(quota * 16);
  count = 0;
  constructor(readonly parts: Mesh[]) {
    for (const mesh of parts) {
      mesh.isPickable = false;
      mesh.isVisible = false;
      mesh.thinInstanceSetBuffer("matrix", this.matrices, 16, false);
      mesh.thinInstanceCount = 0;
    }
  }
  flush() {
    for (const mesh of this.parts) {
      mesh.isVisible = this.count > 0;
      mesh.thinInstanceCount = this.count;
      if (this.count) {
        mesh.thinInstanceBufferUpdated("matrix");
        mesh.thinInstanceRefreshBoundingInfo();
      }
    }
  }
}

function skin(body: TransformNode) {
  return body.getChildMeshes().filter((m): m is Mesh =>
    m instanceof Mesh && !!m.skeleton && m.getTotalVertices() > 0);
}

export class FallenSoldiers {
  private poses = new Map<string, {near: Batch; far: Batch}>();
  private bodies: {pose:string; matrix:Matrix; remaining:number; x:number; z:number}[] = [];
  private reduced: {indices: Uint32Array; original: number}[] = [];
  private lastX = Infinity;
  private lastZ = Infinity;
  private dirty = false;

  // The four weapon variants use the same armour. Prepare the index sets
  // during squad loading, outside the shot / animation update.
  async prepare(body: TransformNode) {
    if (!MeshoptSimplifier.supported) return;
    await MeshoptSimplifier.ready;
    for (const mesh of skin(body)) {
      const source = new Uint32Array(mesh.getIndices()!);
      const vertices = new Float32Array(mesh.getVerticesData(VertexBuffer.PositionKind)!);
      const [indices] = MeshoptSimplifier.simplify(source, vertices, 3,
        Math.min(source.length, Math.max(72, Math.floor(source.length / 18) * 3)),
        0.018, ["Permissive"]);
      this.reduced.push({indices, original:source.length});
    }
  }

  private bake(body: TransformNode) {
    const inverse = body.computeWorldMatrix(true).clone().invert();
    const near: Mesh[] = [], far: Mesh[] = [];
    const parts = skin(body);
    // Culling can otherwise skip the last skeleton update behind the camera.
    for (const skeleton of new Set(parts.map(m => m.skeleton!))) skeleton.prepare(true);
    parts.forEach((source, i) => {
      const mesh = new Mesh("ual-rest", body.getScene());
      mesh.setVerticesData(VertexBuffer.PositionKind, source.getPositionData(true, true)!);
      const normals = source.getNormalsData(true, true);
      if (normals) mesh.setVerticesData(VertexBuffer.NormalKind, normals);
      const uv = source.getVerticesData(VertexBuffer.UVKind);
      if (uv) mesh.setVerticesData(VertexBuffer.UVKind, uv);
      mesh.setIndices(source.getIndices()!.slice());
      mesh.material = source.material;
      const reduced = this.reduced[i];
      const distant = mesh.clone("ual-rest-distance", null, true)!;
      distant.makeGeometryUnique();
      if (reduced?.original === source.getTotalIndices() && reduced.indices.length)
        distant.setIndices(reduced.indices.slice());
      const local = source.computeWorldMatrix(true).multiply(inverse);
      for (const part of [mesh, distant]) part.bakeTransformIntoVertices(local);
      near.push(mesh);
      far.push(distant);
    });
    return {near:new Batch(near), far:new Batch(far)};
  }

  add(body: TransformNode, pose: string, ground: number) {
    if (!this.poses.has(pose)) this.poses.set(pose, this.bake(body));
    const {x,z} = body.position;
    const matrix = Matrix.Compose(body.scaling, Quaternion.RotationYawPitchRoll(body.rotation.y,0,0),
      new Vector3(x,ground + 0.035,z));
    this.bodies.push({pose,matrix,remaining:60,x,z});
    this.dirty = true;
  }

  update(dt: number, player: Point) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      if ((this.bodies[i]!.remaining -= dt) > 0) continue;
      this.bodies.splice(i, 1);
      this.dirty = true;
    }
    if (!this.dirty && (!this.bodies.length ||
      Math.hypot(player.x-this.lastX, player.z-this.lastZ) < 1)) return;
    this.lastX = player.x;
    this.lastZ = player.z;
    this.dirty = false;
    for (const {near,far} of this.poses.values()) near.count = far.count = 0;
    for (const body of this.bodies) {
      const distance = Math.hypot(body.x-player.x,body.z-player.z);
      if (distance > 70) continue;
      const pose = this.poses.get(body.pose)!;
      const batch = distance < 12 ? pose.near : pose.far;
      body.matrix.copyToArray(batch.matrices, batch.count++ * 16);
    }
    for (const {near,far} of this.poses.values()) {
      near.flush();
      far.flush();
    }
  }

  dispose() {
    for (const {near,far} of this.poses.values())
      for (const part of [...near.parts,...far.parts]) part.dispose();
    this.poses.clear();
    this.bodies.length = this.reduced.length = 0;
  }
}
