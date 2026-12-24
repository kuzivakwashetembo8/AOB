import { Color3, Mesh, StandardMaterial, VertexData, type TransformNode } from "@babylonjs/core";

export function useTrafficShell(distance: number, wasFar: boolean, pinned: boolean) {
  return !pinned && distance > (wasFar ? 19 : 24);
}
export function unpackShell(data: ArrayBuffer, paint: string) {
  const view = new DataView(data),
    n = view.getUint32(0, true),
    count = view.getUint32(4, true);
  if (n === 0 || n > 65535 || !count || count % 3 || data.byteLength !== 8 + 20 * n + count * 2)
    throw Error("Invalid traffic geometry");
  const positions = new Float32Array(3 * n),
    normals = new Float32Array(3 * n),
    colors = new Float32Array(4 * n);
  const shade = paint === "source" ? null : Color3.FromHexString(paint).asArray();
  for (let i = 0; i < n; i++) {
    const base = 8 + 20 * i;
    for (let c = 0; c < 3; c++) {
      positions[3 * i + c] = view.getFloat32(base + 4 * c, true);
      normals[3 * i + c] = view.getInt8(base + 12 + c) / 127;
      colors[4 * i + c] =
        shade && view.getUint8(base + 15) ? shade[c]! : view.getUint8(base + 16 + c) / 255;
    }
    colors[4 * i + 3] = 1;
  }
  const indices = new Uint16Array(data, 8 + 20 * n, count);
  if (indices.some((index) => index >= n)) throw Error("Invalid traffic index");
  return { positions, normals, colors, indices };
}
export function createTrafficShell(data: ArrayBuffer, paint: string, root: TransformNode) {
  const scene = root.getScene(),
    geometry = unpackShell(data, paint);
  const mesh = new Mesh(root.name + ":traffic-shell", scene);
  const vertices = new VertexData();
  Object.assign(vertices, geometry);
  vertices.applyToMesh(mesh);
  // Match the GLB loader's handedness conversion without inheriting its enabled state.
  mesh.parent = root.parent;
  mesh.position.copyFrom(root.position);
  mesh.scaling.copyFrom(root.scaling);
  mesh.rotation.copyFrom(root.rotation);
  mesh.rotationQuaternion = root.rotationQuaternion?.clone() ?? null;
  const material = new StandardMaterial(mesh.name, scene);
  material.backFaceCulling = false;
  material.specularColor.setAll(0.12);
  material.emissiveColor.setAll(0.035);
  mesh.material = material;
  mesh.isPickable = false;
  mesh.setEnabled(false);
  return mesh;
}
