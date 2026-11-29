import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {
 Bone,Matrix,Mesh,NullEngine,Quaternion,Scene,Skeleton,TransformNode,Vector3,VertexBuffer,
 type AssetContainer,
} from "@babylonjs/core";
import {createReeseFirstPersonArms001,reeseArmTriangles001,solveReeseCameraArm001}
 from "../game/character/reese-first-person-arms-001";

const read=(path:string)=>readFileSync(resolve(process.cwd(),path),"utf8");
describe("FPV-HANDS-001 camera-space arm geometry",()=>{
 it("keeps only complete triangles with dominant arm skinning",()=>{
  const joints=[1,0,0,0,1,0,0,0,1,0,0,0, 8,0,0,0,8,0,0,0,8,0,0,0];
  const weights=[1,0,0,0,1,0,0,0,1,0,0,0, 1,0,0,0,1,0,0,0,1,0,0,0];
  expect(reeseArmTriangles001([0,1,2,3,4,5,0,1,3],joints,weights,new Set([1])))
   .toEqual([0,1,2]);
 });
 it("normalizes joint weights and rejects degenerate or detached triangles",()=>{
  const joints=[4,0,0,0,4,0,0,0,4,0,0,0];
  const weights=[75,25,0,0,20,80,0,0,100,0,0,0];
  expect(reeseArmTriangles001([0,1,2,0,2,2],joints,weights,new Set([4])))
   .toEqual([]);
  expect(reeseArmTriangles001([0,1,2],joints,weights,new Set([4]),.2))
   .toEqual([0,1,2]);
 });
 it("keeps third-person geometry untouched and never allocates another weapon",()=>{
  const arms=read("src/game/character/reese-first-person-arms-001.ts");
  const player=read("src/game/character/reese-player-001.ts");
  expect(arms).toContain("mesh.makeGeometryUnique()");
  expect(arms).toContain("mesh.setIndices(filtered)");
  expect(arms).toContain("source.instantiateModelsToScene");
  expect(arms).toContain("solveReeseCameraArm001");
  expect(player).toContain("createReeseFirstPersonArms001(scene,source,scale)");
  expect(player).toContain("firstPersonArms?.dispose()");
  expect(player).toContain('root.parent=firstPersonMount');
  expect(player).toContain('root.parent=weaponMount');
  expect(arms).not.toContain("createReeseWeapon001(");
 });
 it("keeps the canonical character asset and 70-animation contract",()=>{
  const player=read("src/game/character/reese-player-001.ts");
  expect(player).toContain('REESE_PLAYER_PATH_001="/GLBs/Characters/Reese.glb"');
  expect(player).toContain("REESE_PLAYER_EXPECTED_ANIMATIONS_001=70");
 });
});

describe("FPV-HANDS-001 actual Babylon mesh/skin integration",()=>{
 it("retains real arm triangles, activates the camera rig and produces grip witnesses",()=>{
  const engine=new NullEngine();
  const scene=new Scene(engine);
  const skeleton=new Skeleton("fpv-integration-skeleton","fpv-integration-skeleton",scene);
  const names=["LeftArm","LeftForeArm","LeftHand","RightArm","RightForeArm","RightHand","Hips"];
  const bones=names.map((name,i)=>new Bone(name,skeleton,
   i===1? skeleton.bones[0]:i===2?skeleton.bones[1]:
   i===4?skeleton.bones[3]:i===5?skeleton.bones[4]:null,
   Matrix.Translation(i===3?.18:i===0?-.18:0,i===1||i===4?-.25:i===2||i===5?-.25:0,0)));
  const mesh=new Mesh("Reese-fixture-skinned-primitive",scene);
  mesh.skeleton=skeleton;
  const positions=[
   -.2,0,0, -.2,-.25,0, -.12,-.5,0,
    .2,0,0, .2,-.25,0, .12,-.5,0,
    0,1,0, .1,1,0, 0,1.1,0,
  ];
  mesh.setVerticesData(VertexBuffer.PositionKind,positions);
  mesh.setVerticesData(VertexBuffer.NormalKind,
   Array.from({length:9},()=>[0,0,-1]).flat());
  mesh.setVerticesData(VertexBuffer.MatricesIndicesKind,
   [...Array.from({length:3},()=>[0,0,0,0]).flat(),
    ...Array.from({length:3},()=>[3,0,0,0]).flat(),
    ...Array.from({length:3},()=>[6,0,0,0]).flat()]);
  mesh.setVerticesData(VertexBuffer.MatricesWeightsKind,
   Array.from({length:9},()=>[1,0,0,0]).flat());
  mesh.setIndices([0,1,2,3,4,5,6,7,8]);
  mesh.numBoneInfluencers=4;
  let disposed=false;
  const mock={
   instantiateModelsToScene(_name:(name:string)=>string,_materials:boolean,
    options?:{doNotInstantiate?:boolean}){
    expect(options?.doNotInstantiate).toBe(true);
    return {rootNodes:[mesh],skeletons:[skeleton],animationGroups:[],
     dispose(){disposed=true;mesh.dispose();skeleton.dispose();}};
   },
  } as unknown as AssetContainer;
  try{
   const arms=createReeseFirstPersonArms001(scene,mock,1);
   expect(arms.triangleCount).toBe(2);
   const cameraSpace=new TransformNode("camera-space",scene);
   arms.attach(cameraSpace);
   expect(arms.visibleMeshCount).toBe(1);
   expect(Array.from(mesh.getIndices()??[])).toEqual([0,1,2,3,4,5]);
   const weapon=new TransformNode("single-existing-weapon",scene);
   weapon.parent=cameraSpace;
   weapon.metadata={gripR:[.15,-.34,.12],gripL:[-.15,-.34,.12]};
   arms.update(weapon,"m4a1",false);
   scene.onBeforeRenderObservable.notifyObservers(scene);
   expect(Number.isFinite(arms.gripErrors.right)).toBe(true);
   expect(Number.isFinite(arms.gripErrors.left)).toBe(true);
   arms.attach(null);
   expect(arms.visibleMeshCount).toBe(0);
   arms.dispose();
   expect(disposed).toBe(true);
   weapon.dispose();cameraSpace.dispose();
  }finally{scene.dispose();engine.dispose();}
 });
});

describe("FPV-HANDS-001 linked glTF bone grip solver",()=>{
 it("moves linked arm nodes and GPU skinning source toward an actual weapon grip",()=>{
  const engine=new NullEngine();
  const scene=new Scene(engine);
  try{
   const skeleton=new Skeleton("linked-test-skeleton","linked-test-skeleton",scene);
   const shoulder=new Bone("RightArm",skeleton,null,Matrix.Identity());
   const elbow=new Bone("RightForeArm",skeleton,shoulder,Matrix.Translation(0,-.25,-.08));
   const hand=new Bone("RightHand",skeleton,elbow,Matrix.Translation(0,-.25,-.1));
   const root=new TransformNode("viewmodel-root",scene);
   root.position.set(.1,-.4,.1);
   const shoulderNode=new TransformNode("RightArm-node",scene);
   shoulderNode.position.set(.2,-.25,.55);shoulderNode.parent=root;
   const elbowNode=new TransformNode("RightForeArm-node",scene);
   elbowNode.position.set(0,-.25,-.08);elbowNode.parent=shoulderNode;
   const handNode=new TransformNode("RightHand-node",scene);
   handNode.position.set(0,-.25,-.1);handNode.parent=elbowNode;
   shoulderNode.rotationQuaternion=Quaternion.Identity();
   elbowNode.rotationQuaternion=Quaternion.Identity();
   handNode.rotationQuaternion=Quaternion.Identity();
   shoulder.linkTransformNode(shoulderNode);
   elbow.linkTransformNode(elbowNode);
   hand.linkTransformNode(handNode);
   const mesh=new Mesh("actual-skinned-mesh",scene);mesh.skeleton=skeleton;
   handNode.computeWorldMatrix(true);
   const target=new Vector3(.18,-.83,.23);
   const before=Vector3.Distance(handNode.getAbsolutePosition(),target);
   const result=solveReeseCameraArm001({shoulder,elbow,hand,mesh},target);
   handNode.computeWorldMatrix(true);
   const after=Vector3.Distance(handNode.getAbsolutePosition(),target);
   expect(before).toBeGreaterThan(.15);
   expect(after).toBeLessThan(before*.5);
   expect(result).toBeCloseTo(after,5);
   expect(shoulderNode.rotationQuaternion!.equals(Quaternion.Identity())).toBe(false);
   // Skeleton.prepare must retain the linked node pose instead of reverting it.
   skeleton.prepare();
   handNode.computeWorldMatrix(true);
   expect(Vector3.Distance(handNode.getAbsolutePosition(),target)).toBeCloseTo(after,5);
   // No source actor or weapon root was rotated/reparented by this solver.
   expect(root.rotationQuaternion).toBeNull();
  }finally{scene.dispose();engine.dispose();}
 });
});
