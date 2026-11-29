/**
 * FPV-HANDS-001: camera-space Reese arms, extracted from the owner's skinned GLB.
 *
 * The cloned model is only a source of actual arm triangles, textures, bones
 * and animation tracks. Its torso, head and legs never enter the render path.
 * No duplicate weapon model is created.
 */
import {
  AbstractMesh, AnimationGroup, Bone, Mesh, Quaternion, TransformNode,
  Vector3, VertexBuffer, type AssetContainer, type Scene,
} from "@babylonjs/core";
import { Space } from "@babylonjs/core/Maths/math.axis";
import type { ReeseWeaponId001 } from "../weapons/gun-runtime-001";

const armName = /(?:shoulder|forearm|arm|hand|thumb|index|middle|ring|pinky)/i;
const nameKey = (s:string) => s.toLowerCase().replace(/[^a-z0-9]/g,"");

/** Preserve only complete triangles dominated by the arm/hand joints. */
export function reeseArmTriangles001(
  indices: ArrayLike<number>, joints: ArrayLike<number>, weights: ArrayLike<number>,
  armJoints: ReadonlySet<number>, threshold=.48,
): number[] {
  const affinity:number[]=[];
  for(let v=0;v<Math.floor(joints.length/4);v++){
    let total=0,arm=0;
    for(let k=0;k<4;k++){
      const joint=Number(joints[v*4+k]);
      const weight=Number(weights[v*4+k]);
      if(!Number.isFinite(weight)||weight<=0)continue;
      total+=weight;
      if(armJoints.has(joint))arm+=weight;
    }
    affinity.push(total>0?arm/total:0);
  }
  const result:number[]=[];
  for(let i=0;i+2<indices.length;i+=3){
    const a=Number(indices[i]),b=Number(indices[i+1]),c=Number(indices[i+2]);
    if(a===b||a===c||b===c)continue;
    if((affinity[a]??0)>=threshold&&(affinity[b]??0)>=threshold&&(affinity[c]??0)>=threshold)
      result.push(a,b,c);
  }
  return result;
}

type ArmChain = { shoulder:Bone; elbow:Bone; hand:Bone; mesh:AbstractMesh };

/**
 * CCD adjusts only the cloned first-person arm bones, never the world actor.
 * World-space targets come from the existing authoritative weapon's grip nodes.
 */
export function solveReeseCameraArm001(chain:ArmChain,target:Vector3):number {
  const {shoulder,elbow,hand,mesh}=chain;
  mesh.computeWorldMatrix(true);
  for(let iteration=0;iteration<8;iteration++){
    const wrist=hand.getAbsolutePosition(mesh);
    if(Vector3.DistanceSquared(wrist,target)<.0001)break;
    for(const joint of [elbow,shoulder]){
      const pivot=joint.getAbsolutePosition(mesh);
      const from=hand.getAbsolutePosition(mesh).subtract(pivot);
      const to=target.subtract(pivot);
      const fromLength=from.length(),toLength=to.length();
      if(fromLength<1e-5||toLength<1e-5)continue;
      from.scaleInPlace(1/fromLength);to.scaleInPlace(1/toLength);
      const dot=Math.max(-1,Math.min(1,Vector3.Dot(from,to)));
      const axis=Vector3.Cross(from,to);
      if(axis.lengthSquared()<1e-9)continue;
      axis.normalize();
      const angle=Math.min(.35,Math.acos(dot));
      const delta=Quaternion.RotationAxis(axis,angle);
      const existing=joint.getRotationQuaternion(Space.WORLD,mesh)??Quaternion.Identity();
      joint.setRotationQuaternion(delta.multiply(existing),Space.WORLD,mesh);
    }
  }
  return Vector3.Distance(hand.getAbsolutePosition(mesh),target);
}

export function createReeseFirstPersonArms001(
  scene:Scene,source:AssetContainer,scale:number,
){
  // We must own editable real Mesh geometry. An InstancedMesh cannot have\n  // per-viewmodel indices or an independently animated skeleton.\n  const clone=source.instantiateModelsToScene(name=>"reese-fpv-arms:"+name,true,\n    {doNotInstantiate:true});
  const root=new TransformNode("reese-fpv-arms-root",scene);
  root.scaling.setAll(scale);
  // The GLB is authored with a ~1.7m standing body. Translate that rig
  // behind/below the optical center before solving toward the weapon.
  root.position.set(0,-1.58,-.18);
  for(const node of clone.rootNodes)node.parent=root;
  const meshes=new Set<AbstractMesh>();
  for(const node of clone.rootNodes){
    if(node instanceof AbstractMesh)meshes.add(node);
    for(const mesh of node.getChildMeshes(false))meshes.add(mesh);
  }
  let triangles=0;
  const retained:Mesh[]=[];
  const extractionAudit:{name:string;vertices:number;armTriangles:number;reason?:string}[]=[];
  for(const mesh of meshes){
    if(!(mesh instanceof Mesh)||!mesh.skeleton||!mesh.getTotalVertices()){\n      if(mesh.getTotalVertices()>0)extractionAudit.push({name:mesh.name,vertices:mesh.getTotalVertices(),armTriangles:0,reason:"Not an editable skinned Mesh"});\n      continue;\n    }
    const armJoints=new Set<number>();
    for(let i=0;i<mesh.skeleton.bones.length;i++)
      if(armName.test(mesh.skeleton.bones[i]?.name??""))armJoints.add(i);
    const joints=mesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
    const weights=mesh.getVerticesData(VertexBuffer.MatricesWeightsKind);
    const indices=mesh.getIndices();
    if(!indices||!joints||!weights){\n      extractionAudit.push({name:mesh.name,vertices:mesh.getTotalVertices(),armTriangles:0,reason:"Missing indexed skin geometry"});\n      mesh.setEnabled(false);continue;\n    }\n    const filtered=reeseArmTriangles001(indices,joints,weights,armJoints);\n    extractionAudit.push({name:mesh.name,vertices:mesh.getTotalVertices(),armTriangles:filtered.length/3});\n    if(!filtered.length){mesh.setEnabled(false);continue;}
    // Cloned source meshes may share a geometry object with the world actor.
    // Isolate it before replacing triangle indices, so third person is unchanged.
    mesh.makeGeometryUnique();
    mesh.setIndices(filtered);\n    // GLB source materials/meshes may inherit hidden state from the asset\n    // container. Only the extracted arm triangles are ever activated.\n    mesh.isVisible=true;mesh.visibility=1;mesh.setEnabled(true);\n    mesh.alwaysSelectAsActiveMesh=true;\n    mesh.isPickable=false;\n    mesh.checkCollisions=false;\n    retained.push(mesh);\n    triangles+=filtered.length/3;
  }
  const bones=clone.skeletons.flatMap(s=>s.bones);
  const reference=retained[0]??null;
  const chain=(side:"Left"|"Right"):ArmChain|null=>{
    if(!reference)return null;
    const pick=(part:string)=>bones.find(b=>nameKey(b.name).endsWith(nameKey(side+part)));
    const shoulder=pick("Arm"),elbow=pick("ForeArm"),hand=pick("Hand");
    const mesh=retained.find(m=>m.skeleton===hand?.getSkeleton());
    return shoulder&&elbow&&hand&&mesh?{shoulder,elbow,hand,mesh}:null;
  };
  const right=chain("Right"),left=chain("Left");
  if(!triangles||!right||!left){\n    console.error("[FPV-HANDS-001] Failed real-mesh extraction",\n      {triangles,retained:retained.length,extractionAudit,\n       bones:bones.map(b=>b.name)});\n    clone.dispose();root.dispose();\n    throw new Error("FPV-HANDS-001: Reese skinned arm extraction failed");\n  }\n  console.info("[FPV-HANDS-001] Extracted real skinned arm geometry",\n    {triangles,meshCount:retained.length,extractionAudit});
  const rightArm:ArmChain=right,leftArm:ArmChain=left;
  let active:AnimationGroup|null=null;
  let mounted:TransformNode|null=null;
  let reported=false;\n  let pendingWeapon:TransformNode|null=null;\n  let pendingId:ReeseWeaponId001|null=null;\n  let observedFrames=0;\n  let gripResidualR=Infinity,gripResidualL=Infinity;\n  const clips=clone.animationGroups;
  function setAnimation(id:ReeseWeaponId001|null,aiming:boolean){
    if(!id||!mounted){active?.stop();active=null;return;}
    const names=id==="p19"
      ?["pistol_aim","Pistol aim"]
      :aiming?["rifle_aim","Rifle aim idle"]
      :["rifle_idle","Rifle idle (low ready)","rifle_aim","Rifle aim idle"];
    const next=names.map(name=>clips.find(c=>nameKey(c.name).endsWith(nameKey(name))))
      .find((c):c is AnimationGroup=>!!c)??null;
    if(next===active)return;
    active?.stop();active=next;
    active?.start(true);
  }
  function attach(parent:TransformNode|null){\n    if(parent===mounted)return;\n    mounted=parent;root.parent=parent;\n    root.setEnabled(!!parent);\n    if(!parent){\n      pendingWeapon=null;pendingId=null;active?.stop();active=null;\n      reported=false;observedFrames=0;\n    }\n  }
  function update(
    weapon:TransformNode|null,id:ReeseWeaponId001|null,aiming:boolean,
  ){
    setAnimation(id,aiming);
    pendingWeapon=weapon;pendingId=id;
  }
  // Babylon evaluates the imported animation groups during scene.render().
  // Solve *after* animation evaluation and immediately before rendering,
  // otherwise the authored keyframes overwrite our grip correction.
  const renderObserver=scene.onBeforeRenderObservable.add(()=>{
    const weapon=pendingWeapon,id=pendingId;
    if(!weapon||!mounted||!id)return;
    root.computeWorldMatrix(true);
    weapon.computeWorldMatrix(true);
    const grip=(key:"gripR"|"gripL"):Vector3|null=>{
      const values=weapon.metadata?.[key] as number[]|null|undefined;
      return values&&values.length>=3
        ?Vector3.TransformCoordinates(
          new Vector3(values[0]??0,values[1]??0,values[2]??0),weapon.getWorldMatrix())
        :null;
    };
    const rightGrip=grip("gripR"),leftGrip=grip("gripL");
    if(!rightGrip)return;
    gripResidualR=solveReeseCameraArm001(rightArm,rightGrip);
    gripResidualL=leftGrip?solveReeseCameraArm001(leftArm,leftGrip):0;
    observedFrames++;
    if(!reported||observedFrames===30){
      const camera=scene.activeCamera;
      const visible=retained.filter(mesh=>mesh.isEnabled()&&mesh.isVisible&&mesh.visibility>0);
      const diagnostics={
        weapon:id,frame:observedFrames,triangles,meshCount:retained.length,
        enabledMeshes:visible.length,viewmodelEnabled:root.isEnabled(),
        camera:camera?.name??null,
        rightError:gripResidualR,leftError:gripResidualL,
        rightWrist:rightArm.hand.getAbsolutePosition(rightArm.mesh).asArray(),
        leftWrist:leftArm.hand.getAbsolutePosition(leftArm.mesh).asArray(),
        rightGrip:rightGrip.asArray(),leftGrip:leftGrip?.asArray()??null,
      };
      console.info("[FPV-HANDS-001] Live pre-render arm witness",diagnostics);
      if(!visible.length||!root.isEnabled()||
         !Number.isFinite(gripResidualR)||!Number.isFinite(gripResidualL))
        console.error("[FPV-HANDS-001] INVALID first-person arm render state",diagnostics);
      if(observedFrames===30&&
        (gripResidualR>.15||(leftGrip&&gripResidualL>.15)))
        console.error("[FPV-HANDS-001] Grip residual outside acceptance tolerance",diagnostics);
      reported=true;
    }
  });
  root.setEnabled(false);
  return {
    attach,update,dispose(){\n      attach(null);scene.onBeforeRenderObservable.remove(renderObserver);\n      clone.dispose();root.dispose();\n    },\n    get triangleCount(){return triangles;},\n    get visibleMeshCount(){return retained.filter(m=>m.isEnabled()&&m.isVisible&&m.visibility>0).length;},\n    get gripErrors(){return {right:gripResidualR,left:gripResidualL};},
  };
}
