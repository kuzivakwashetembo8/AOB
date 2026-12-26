// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { LoadAssetContainerAsync, Mesh, NullEngine, Scene, TransformNode } from "@babylonjs/core";
import "@babylonjs/loaders/glTF/index.js";
import { FallenSoldiers } from "../game/experiments/fallen-soldiers";

it("keeps both poses for a minute with bounded meshes and restores detail on approach", async () => {
  const engine = new NullEngine(), scene = new Scene(engine);
  try {
    const file = readFileSync("public/GLBs/Characters/Soldiers/soldier-vesper.glb");
    const asset = await LoadAssetContainerAsync(new Uint8Array(file), scene, {pluginExtension:".glb"});
    const model = asset.instantiateModelsToScene(n => n, false, {doNotInstantiate:true});
    const body = new TransformNode("source", scene);
    for (const node of model.rootNodes) node.parent = body;
    const fallen = new FallenSoldiers();
    await fallen.prepare(body);
    const meshCount = scene.meshes.length, nodeCount = scene.transformNodes.length;
    const player = {x:0,y:1,z:0};
    const active = () => scene.meshes.filter((m):m is Mesh =>
      m instanceof Mesh && m.name.startsWith("ual-rest") && m.isVisible);
    const triangles = () => active().reduce((n,m)=>n+m.thinInstanceCount*m.getTotalIndices()/3,0);
    body.position.z = 25;
    for(let i=0;i<100;i++) fallen.add(body,i%2?"front":"back",0);
    fallen.update(1,player);
    const distant = triangles();
    expect(distant).toBeGreaterThan(0);
    expect(scene.transformNodes).toHaveLength(nodeCount);
    expect(scene.meshes.length-meshCount).toBeLessThanOrEqual(16);
    fallen.update(1,{...player,z:-100});
    expect(active()).toHaveLength(0);
    fallen.update(57.9,{...player,z:24});
    expect(triangles()).toBeGreaterThan(distant*2);
    expect(active().every(m=>m.thinInstanceCount===50)).toBe(true);
    fallen.update(.11,player);
    expect(active()).toHaveLength(0);
    fallen.dispose();
    expect(scene.meshes).toHaveLength(meshCount);
    model.dispose();
    asset.dispose();
  } finally {
    scene.dispose();
    engine.dispose();
  }
},20000);
