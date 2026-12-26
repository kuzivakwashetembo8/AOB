import { Mesh, Quaternion, TransformNode, VertexBuffer } from "@babylonjs/core";

// Bake each landing pose once. Copies share vertex buffers and materials,
// with no active skeletons, animations, AI or collision targets.
function bake(body: TransformNode) {
  const inverse = body.computeWorldMatrix(true).clone().invert();
  const parts: Mesh[] = [];
  for (const source of body.getChildMeshes()) {
    if (!(source instanceof Mesh) || !source.skeleton || !source.getTotalVertices()) continue;
    // When Reese turns away, frustum culling can skip the last skeleton update.
    source.skeleton.prepare(true);
    const mesh = new Mesh("ual-rest", body.getScene());
    mesh.setVerticesData(VertexBuffer.PositionKind, source.getPositionData(true, true)!);
    const normals = source.getNormalsData(true, true);
    if (normals) mesh.setVerticesData(VertexBuffer.NormalKind, normals);
    const uv = source.getVerticesData(VertexBuffer.UVKind);
    if (uv) mesh.setVerticesData(VertexBuffer.UVKind, uv);
    mesh.setIndices(source.getIndices()!);
    mesh.material = source.material;
    mesh.isPickable = false;
    mesh.rotationQuaternion = Quaternion.Identity();
    source.computeWorldMatrix(true).multiply(inverse).decompose(
      mesh.scaling, mesh.rotationQuaternion, mesh.position,
    );
    mesh.isVisible = false;
    parts.push(mesh);
  }
  return parts;
}

export class FallenSoldiers {
  private poses = new Map<string, Mesh[]>();
  private bodies: { anchor: TransformNode; remaining: number }[] = [];

  add(body: TransformNode, pose: string, ground: number) {
    const parts = this.poses.get(pose) ?? bake(body);
    this.poses.set(pose, parts);
    const anchor = new TransformNode("ual-fallen", body.getScene());
    anchor.position.copyFrom(body.position);
    anchor.position.y = ground + 0.035;
    anchor.scaling.copyFrom(body.scaling);
    anchor.rotation.y = body.rotation.y;
    for (const mesh of parts) {
      const copy = mesh.createInstance("ual-rest-" + pose);
      copy.parent = anchor;
      copy.isVisible = true;
      copy.isPickable = false;
      copy.freezeWorldMatrix();
    }
    this.bodies.push({ anchor, remaining: 60 });
  }

  update(dt: number) {
    for (let i = this.bodies.length - 1; i >= 0; i--) {
      if ((this.bodies[i]!.remaining -= dt) > 0) continue;
      this.bodies[i]!.anchor.dispose();
      this.bodies.splice(i, 1);
    }
  }

  dispose() {
    this.bodies.forEach(({ anchor }) => anchor.dispose());
    this.poses.forEach(parts => parts.forEach(part => part.dispose()));
    this.bodies.length = 0;
    this.poses.clear();
  }
}
