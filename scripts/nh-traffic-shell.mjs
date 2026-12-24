// Build a single static exterior for cars too small to resolve wheel motion.
// Store positions in glTF scene coordinates. Babylon supplies the same root
// conversion and fit as for the car's detailed GLB.
import sharp from "sharp";
import { Matrix4, Matrix3, Vector3 } from "three";
import { MeshoptSimplifier as opt } from "meshoptimizer";
import { writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const paint = {
  revuelto: ["car_paint_v3_03", "M_CarPaint"],
  bmw: ["Mesheszx1Mtl"],
  rover: ["Car Paint "],
};
const byte = (x) => Math.round(Math.max(0, Math.min(1, x)) * 255);
const linear = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
export async function buildTrafficShell(doc, id, out) {
  const positions = [],
    attributes = [],
    indices = [],
    cache = new Map(),
    v = new Vector3(),
    tmp = [];
  for (const node of doc.getRoot().listNodes()) {
    if (!node.getMesh()) continue;
    const world = new Matrix4().fromArray(node.getWorldMatrix()),
      normals = new Matrix3().getNormalMatrix(world);
    const reverse = world.determinant() < 0;
    for (const p of node.getMesh().listPrimitives()) {
      if (p.getMode() !== 4) throw Error("Non-triangle vehicle geometry");
      const pos = p.getAttribute("POSITION"),
        normal = p.getAttribute("NORMAL"),
        uv = p.getAttribute("TEXCOORD_0"),
        mat = p.getMaterial();
      const tex = mat?.getBaseColorTexture(),
        color = mat?.getBaseColorFactor() ?? [1, 1, 1, 1];
      const tint = !tex && paint[id]?.includes(mat?.getName()) ? 1 : 0;
      if (tex && uv && !cache.has(tex))
        cache.set(
          tex,
          await sharp(Buffer.from(tex.getImage()))
            .resize({ width: 1024, withoutEnlargement: true })
            .removeAlpha()
            .toColourspace("srgb")
            .raw()
            .toBuffer({ resolveWithObject: true }),
        );
      const image = cache.get(tex),
        start = positions.length / 3;
      for (let j = 0; j < pos.getCount(); j++) {
        v.fromArray(pos.getElement(j, tmp)).applyMatrix4(world);
        positions.push(v.x, v.y, v.z);
        if (normal) v.fromArray(normal.getElement(j, tmp)).applyNormalMatrix(normals);
        else v.set(0, 1, 0);
        attributes.push(v.x, v.y, v.z);
        let offset = 0;
        if (image && uv) {
          const [u, w] = uv.getElement(j, tmp),
            { width, height } = image.info;
          offset =
            3 *
            (Math.floor((w - Math.floor(w)) * height) * width +
              Math.floor((u - Math.floor(u)) * width));
        }
        for (let c = 0; c < 3; c++) {
          let value = color[c] * (image ? linear(image.data[offset + c] / 255) : 1);
          if (mat?.getAlphaMode() === "BLEND") value = 0.025 + 0.16 * value;
          attributes.push(Math.sqrt(Math.min(1, value)));
        }
        attributes.push(tint);
      }
      const ix = p.getIndices()?.getArray();
      for (let i = 0; i < (ix?.length ?? pos.getCount()); i += 3) {
        const a = ix ? ix[i] : i,
          b = ix ? ix[i + 1] : i + 1,
          c = ix ? ix[i + 2] : i + 2;
        indices.push(start + a, start + (reverse ? c : b), start + (reverse ? b : c));
      }
    }
  }
  const xyz = Float32Array.from(positions),
    attrs = Float32Array.from(attributes);
  const [ix] = opt.simplifyWithAttributes(
    Uint32Array.from(indices),
    xyz,
    3,
    attrs,
    7,
    [0.003, 0.003, 0.003, 0.015, 0.015, 0.015, 0.05],
    null,
    3 * 8500,
    0.012,
    ["Permissive", "Prune"],
  );
  const [map, n] = opt.compactMesh(ix);
  if (!ix.length || n > 65535 || !xyz.every(Number.isFinite) || !attrs.every(Number.isFinite))
    throw Error("Invalid traffic shell " + id + " " + n);
  // 20 bytes per vertex: float XYZ, signed normal, paint flag, RGB, pad.
  const data = Buffer.alloc(8 + 20 * n + 2 * ix.length);
  data.writeUInt32LE(n);
  data.writeUInt32LE(ix.length, 4);
  for (let i = 0; i < map.length; i++) {
    if (map[i] >= n) continue;
    const base = 8 + 20 * map[i];
    for (let c = 0; c < 3; c++) {
      data.writeFloatLE(xyz[3 * i + c], base + 4 * c);
      data.writeInt8(Math.round(attrs[7 * i + c] * 127), base + 12 + c);
      data[base + 16 + c] = byte(attrs[7 * i + 3 + c]);
    }
    data[base + 15] = attrs[7 * i + 6];
  }
  ix.forEach((v, i) => data.writeUInt16LE(v, 8 + 20 * n + 2 * i));
  const hash = createHash("sha256").update(data).digest("hex").slice(0, 16);
  const file = id + "-" + hash + ".bin";
  await writeFile(out + "/" + file, data);
  return { file, triangles: ix.length / 3, bytes: data.length };
}
