// Transform only the emitted game, before any offline hashes are generated.
// Original GLBs remain available for editing and source qualification.
import { createHash } from "node:crypto";
import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  readdirSync,
  unlinkSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const root = ".vercel/output/static";
const dir = join(root, "GLBs/Characters");
const hash = (b) => createHash("sha256").update(b).digest("hex");
const align = (n) => Math.ceil(n / 4) * 4;
const files = readdirSync(dir).filter((f) => /^GTD_NPC_.*\.glb$/.test(f));
assert(files.length >= 60, "Incomplete pedestrian set");
const shared = new Set();
let references = 0,
  saved = 0;
mkdirSync(join(dir, "appearance"), { recursive: true });

function parse(b) {
  assert.equal(b.toString("ascii", 0, 4), "glTF");
  assert.equal(b.readUInt32LE(4), 2);
  assert.equal(b.readUInt32LE(8), b.length);
  const end = 20 + b.readUInt32LE(12);
  const doc = JSON.parse(b.toString("utf8", 20, end));
  assert.equal(doc.buffers.length, 1);
  assert.equal(end + 8 + b.readUInt32LE(end), b.length);
  return { doc, bin: b.subarray(end + 8) };
}
function encode(doc, bin) {
  const json = Buffer.from(JSON.stringify(doc));
  const end = 20 + align(json.length);
  const out = Buffer.alloc(end + 8 + align(bin.length));
  out.write("glTF");
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(end - 20, 12);
  out.write("JSON", 16);
  out.fill(32, 20, end);
  json.copy(out, 20);
  out.writeUInt32LE(out.length - end - 8, end);
  out.write("BIN\0", end + 4);
  bin.copy(out, end + 8);
  return out;
}
function bytes(bin, v) {
  assert.equal(v.buffer, 0);
  const start = v.byteOffset ?? 0;
  const data = bin.subarray(start, start + v.byteLength);
  assert.equal(data.length, v.byteLength);
  return data;
}
for (const file of files) {
  const original = read(join("public/GLBs/Characters", file));
  const { doc, bin } = parse(original);
  // All current NPCs use the same repeat + trilinear sampler. Fail closed
  // if an export changes that contract instead of sharing conflicting state.
  assert.deepEqual(doc.samplers, [
    { magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 },
  ]);
  assert(doc.textures.every((t) => (t.sampler ?? 0) === 0));
  const views = doc.bufferViews,
    images = new Set();
  for (const image of doc.images) {
    assert(["image/webp", "image/png", "image/jpeg"].includes(image.mimeType));
    const data = bytes(bin, views[image.bufferView]);
    const uri = "appearance/" + hash(data) + "." + image.mimeType.slice(6);
    if (!shared.has(uri)) {
      write(join(dir, uri), data);
      shared.add(uri);
      saved -= data.length;
    }
    references++;
    images.add(image.bufferView);
    delete image.bufferView;
    image.uri = uri;
  }
  // Preserve the bytes of every geometry, skeleton, animation and Draco view.
  const packed = Buffer.alloc(bin.length),
    ids = new Map();
  let offset = 0;
  doc.bufferViews = [];
  views.forEach((v, i) => {
    if (images.has(i)) return;
    ids.set(i, doc.bufferViews.length);
    doc.bufferViews.push({ ...v, byteOffset: offset });
    const data = bytes(bin, v);
    assert.equal(data.copy(packed, offset), data.length);
    offset += align(data.length);
  });
  function remap(node) {
    if (!node || typeof node !== "object") return;
    if (Object.hasOwn(node, "bufferView")) {
      assert(ids.has(node.bufferView), "Image view also used for geometry");
      node.bufferView = ids.get(node.bufferView);
    }
    for (const value of Object.values(node)) remap(value);
  }
  remap(doc);
  doc.buffers[0].byteLength = offset;
  const output = encode(doc, packed.subarray(0, offset));
  const result = parse(output);
  for (const [before, after] of ids)
    assert(bytes(result.bin, result.doc.bufferViews[after]).equals(bytes(bin, views[before])));
  for (const image of result.doc.images)
    assert.equal(
      image.uri,
      "appearance/" + hash(read(join(dir, image.uri))) + "." + image.mimeType.slice(6),
    );
  write(join(dir, file), output);
  saved += original.length - output.length;
}
console.log(
  "[NPC] models, references, shared images, bytes saved",
  files.length,
  references,
  shared.size,
  saved,
);

// Only exclude known authoring references. Verify redundant root textures
// against their actual surface catalog copies before dropping them.
const omit = [
  "Mustang.glb",
  "Silver Executive Sedan Concept Views.png",
  "GLBs/Infrastructure/free_city_road_layout_mockup.glb",
  "GLBs/Infrastructure/.gitkeep",
  "AOB Unaccepted Crouch Position.png",
  "COD Accepted Crouch.webp",
  "intended shooting position.jpg",
  "intended shooting position 2.jpg",
  "intended shooting position 3.jpg",
];
for (const family of ["wood", "glass"]) {
  const path = join(root, "assets/surfaces", family);
  const catalog = new Set(readdirSync(path).map((name) => hash(read(join(path, name)))));
  for (const f of readdirSync(root).filter(
    (name) => name.toLowerCase().startsWith(family + " ") && name.endsWith(".webp"),
  )) {
    assert(catalog.has(hash(read(join(root, f)))), "Missing catalog copy of " + f);
    omit.push(f);
  }
}
let excluded = 0;
for (const name of omit) {
  const path = join(root, name);
  if (!existsSync(path)) continue;
  excluded += read(path).length;
  unlinkSync(path);
}
console.log("[Production] excluded authoring and duplicate bytes", excluded);
