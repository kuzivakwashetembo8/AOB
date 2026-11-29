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
  // The glTF loader links bones to TransformNodes. The skeleton copies the
  // linked nodes back into its bone matrices during prepare(), so bone-only
  // rotations are lost at GPU skinning time. Always solve the linked nodes
  // themselves when the imported rig supplies them.
  const shoulderNode=shoulder.getTransformNode();
  const elbowNode=elbow.getTransformNode();
  const handNode=hand.getTransformNode();
  if(shoulderNode&&elbowNode&&handNode){
    for(let iteration=0;iteration<18;iteration++){
      handNode.computeWorldMatrix(true);
      if(Vector3.DistanceSquared(handNode.getAbsolutePosition(),target)<.000025)break;
      for(const joint of [elbowNode,shoulderNode]){
        joint.computeWorldMatrix(true);
        handNode.computeWorldMatrix(true);
        const pivot=joint.getAbsolutePosition().clone();
        const from=handNode.getAbsolutePosition().subtract(pivot);
        const to=target.subtract(pivot);
        const fromLength=from.length(),toLength=to.length();
        if(fromLength<1e-6||toLength<1e-6)continue;
        from.scaleInPlace(1/fromLength);to.scaleInPlace(1/toLength);
        const dot=Math.max(-1,Math.min(1,Vector3.Dot(from,to)));
        const axis=Vector3.Cross(from,to);
        if(axis.lengthSquared()<1e-10)continue;
        axis.normalize();
        // The correction axis is computed in world space, but a linked
        // TransformNode's rotationQuaternion is LOCAL to its parent.
        const parent=joint.parent as TransformNode|null;
        const parentAxis=parent
          ?Vector3.TransformNormal(axis,parent.computeWorldMatrix(true).clone().invert())
          :axis;
        if(parentAxis.lengthSquared()<1e-10)continue;
        parentAxis.normalize();
        const angle=Math.min(.45,Math.acos(dot));
        const prior=joint.rotationQuaternion
          ??Quaternion.FromEulerVector(joint.rotation);
        joint.rotationQuaternion=Quaternion.RotationAxis(parentAxis,angle)
          .multiply(prior).normalize();
        joint.computeWorldMatrix(true);
      }
    }
    handNode.computeWorldMatrix(true);
    return Vector3.Distance(handNode.getAbsolutePosition(),target);
  }
  // Non-glTF skeletons can have no linked nodes. Preserve this secondary
  // path for procedural/test rigs, never as the imported Reese path.
  mesh.computeWorldMatrix(true);
  for(let iteration=0;iteration<8;iteration++){
    if(Vector3.DistanceSquared(hand.getAbsolutePosition(mesh),target)<.0001)break;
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
      const existing=joint.getRotationQuaternion(Space.WORLD,mesh)??Quaternion.Identity();
      joint.setRotationQuaternion(
        Quaternion.RotationAxis(axis,angle).multiply(existing),Space.WORLD,mesh);
    }
  }
  return Vector3.Distance(hand.getAbsolutePosition(mesh),target);
}

export function createReeseFirstPersonArms001(
  scene:Scene,source:AssetContainer,scale:number,
){
  // We must own editable real Mesh geometry. An InstancedMesh cannot have
  // per-viewmodel indices or an independently animated skeleton.
  const clone=source.instantiateModelsToScene(name=>"reese-fpv-arms:"+name,true,
    {doNotInstantiate:true});
  const root=new TransformNode("reese-fpv-arms-root",scene);
  root.scaling.setAll(scale);
  // Audited Reese.glb has a 2.19 m source height, so the game's 1.78 m
  // fit scale puts the arm origins at ~0.81 of their exported coordinates.
  // Facing the rig down the camera's +Z axis brings RightArm to screen-right.
  // A +Z shoulder origin is necessary: the previous -0.18 m offset put the
  // rifle's forward grip beyond the 0.52 m scaled shoulder-to-wrist reach.
  // Keep the shoulder seams low while allowing both hands to reach ready/ADS.
  root.rotation.y=Math.PI;
  root.position.set(.175,-1.75,.50);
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
    if(!(mesh instanceof Mesh)||!mesh.skeleton||!mesh.getTotalVertices()){
      if(mesh.getTotalVertices()>0)extractionAudit.push({name:mesh.name,vertices:mesh.getTotalVertices(),armTriangles:0,reason:"Not an editable skinned Mesh"});
      continue;
    }
    const armJoints=new Set<number>();
    for(let i=0;i<mesh.skeleton.bones.length;i++)
      if(armName.test(mesh.skeleton.bones[i]?.name??""))armJoints.add(i);
    const joints=mesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
    const weights=mesh.getVerticesData(VertexBuffer.MatricesWeightsKind);
    const indices=mesh.getIndices();
    if(!indices||!joints||!weights){
      extractionAudit.push({name:mesh.name,vertices:mesh.getTotalVertices(),armTriangles:0,reason:"Missing indexed skin geometry"});
      mesh.setEnabled(false);continue;
    }
    const filtered=reeseArmTriangles001(indices,joints,weights,armJoints);
    extractionAudit.push({name:mesh.name,vertices:mesh.getTotalVertices(),armTriangles:filtered.length/3});
    if(!filtered.length){mesh.setEnabled(false);continue;}
    // Cloned source meshes may share a geometry object with the world actor.
    // Isolate it before replacing triangle indices, so third person is unchanged.
    mesh.makeGeometryUnique();
    mesh.setIndices(filtered);
    // GLB source materials/meshes may inherit hidden state from the asset
    // container. Only the extracted arm triangles are ever activated.
    mesh.isVisible=true;mesh.visibility=1;mesh.setEnabled(true);
    mesh.alwaysSelectAsActiveMesh=true;
    mesh.isPickable=false;
    mesh.checkCollisions=false;
    retained.push(mesh);
    triangles+=filtered.length/3;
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
  if(!triangles||!right||!left){
    console.error("[FPV-HANDS-001] Failed real-mesh extraction",
      {triangles,retained:retained.length,extractionAudit,
       bones:bones.map(b=>b.name)});
    clone.dispose();root.dispose();
    throw new Error("FPV-HANDS-001: Reese skinned arm extraction failed");
  }
  console.info("[FPV-HANDS-001] Extracted real skinned arm geometry",
    {triangles,meshCount:retained.length,extractionAudit});
  const rightArm:ArmChain=right,leftArm:ArmChain=left;
  let active:AnimationGroup|null=null;
  let mounted:TransformNode|null=null;
  let reported=false;
  let pendingWeapon:TransformNode|null=null;
  let pendingId:ReeseWeaponId001|null=null;
  let observedFrames=0;
  let gripResidualR=Infinity,gripResidualL=Infinity;
  const clips=clone.animationGroups;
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
  function attach(parent:TransformNode|null){
    if(parent===mounted)return;
    mounted=parent;root.parent=parent;
    root.setEnabled(!!parent);
    if(!parent){
      pendingWeapon=null;pendingId=null;active?.stop();active=null;
      reported=false;observedFrames=0;
    }
  }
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
        rightWrist:(rightArm.hand.getTransformNode()?.getAbsolutePosition()
          ??rightArm.hand.getAbsolutePosition(rightArm.mesh)).asArray(),
        leftWrist:(leftArm.hand.getTransformNode()?.getAbsolutePosition()
          ??leftArm.hand.getAbsolutePosition(leftArm.mesh)).asArray(),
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
    attach,update,dispose(){
      attach(null);scene.onBeforeRenderObservable.remove(renderObserver);
      clone.dispose();root.dispose();
    },
    get triangleCount(){return triangles;},
    get visibleMeshCount(){return retained.filter(m=>m.isEnabled()&&m.isVisible&&m.visibility>0).length;},
    get gripErrors(){return {right:gripResidualR,left:gripResidualL};},
  };
}
