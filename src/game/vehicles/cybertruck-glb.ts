/** Approved A.O.B. Cybertruck: one source asset, shared materials and real
 * hub-centred assemblies. The GLB's +Z forward and +Y up are retained. */
import {
 AssetContainer,DynamicTexture,PBRMaterial,Quaternion,Scene,Texture,
 TransformNode,Vector3,loadAssetContainerAsync,
} from "@babylonjs/core";

export const CYBERTRUCK_GLB="/GLBs/Cars/AOB_Cybertruck.glb";
export const CYBERTRUCK_WHEEL_NODES=[
 "Front_Left_Wheel","Front_Right_Wheel","Back_Left_Wheel","Back_Right_Wheel",
] as const;
const UP=Vector3.Up(),RIGHT=Vector3.Right();

export async function loadCybertruckGlb(scene:Scene):Promise<AssetContainer>{
 await import("@babylonjs/loaders/glTF");
 const container=await loadAssetContainerAsync(CYBERTRUCK_GLB,scene);
 if(scene.isDisposed)return container;
 try{
  // The existing North Heights scene has no PBR IBL. Give only these source
  // materials a small, local sky/ground reflection, not a scene-wide change.
  if(!scene.environmentTexture){
   const reflection=new DynamicTexture("cybertruck:sky-reflection",{width:128,height:64},scene,true);
   const ctx=reflection.getContext() as CanvasRenderingContext2D;
   const gradient=ctx.createLinearGradient(0,0,0,64);
   gradient.addColorStop(0,"#819ebd");
   gradient.addColorStop(.45,"#d2dce0");
   gradient.addColorStop(.51,"#b8b9b5");
   gradient.addColorStop(.62,"#69747b");
   gradient.addColorStop(1,"#343b42");
   ctx.fillStyle=gradient;ctx.fillRect(0,0,128,64);
   ctx.fillStyle="rgba(255,250,230,.45)";ctx.fillRect(82,10,3,29);
   reflection.update(false);
   reflection.coordinatesMode=Texture.SPHERICAL_MODE;
   reflection.level=.7;
   container.textures.push(reflection);
   for(const material of container.materials){
    if(material instanceof PBRMaterial&&!material.reflectionTexture)
     material.reflectionTexture=reflection;
   }
  }
  return container;
 }catch(error){container.dispose();throw error;}
}

export type CybertruckView={
 anchor:TransformNode;
 wheelbase:number;track:number;radius:number;
 setWheelPose:(spin:number,steer:number)=>void;
 dispose:()=>void;
};

function bounds(root:TransformNode){
 const min=new Vector3(Infinity,Infinity,Infinity);
 const max=new Vector3(-Infinity,-Infinity,-Infinity);
 const meshes=root.getChildMeshes(false).filter(m=>m.getTotalVertices()>0);
 for(const mesh of meshes){
  mesh.computeWorldMatrix(true);
  const box=mesh.getBoundingInfo().boundingBox;
  min.minimizeInPlace(box.minimumWorld);
  max.maximizeInPlace(box.maximumWorld);
 }
 if(!meshes.length||!Number.isFinite(min.x+min.y+min.z+max.x+max.y+max.z))
  throw Error("Cybertruck GLB contains no valid source geometry");
 return {min,max,meshes};
}

/** Fit to the supplied contact length. Reparent each complete source wheel to
 * world-aligned rig pivots before applying yaw and roll, so the glTF-to-
 * Babylon handedness conversion cannot reverse front steering or separate
 * treads from rims. No vertex geometry or PBR material is regenerated. */
export function instantiateCybertruck(
 scene:Scene,source:AssetContainer,name:string,length:number,
):CybertruckView{
 if(!Number.isFinite(length)||length<=0)throw Error("Invalid Cybertruck contact length");
 const entries=source.instantiateModelsToScene(n=>name+":"+n,false);
 const anchor=new TransformNode(name,scene);
 const visual=new TransformNode(name+":fit",scene);
 visual.parent=anchor;
 try{
  for(const root of entries.rootNodes)root.parent=visual;
  const raw=bounds(visual);
  const sourceLength=raw.max.z-raw.min.z;
  if(sourceLength<.9||sourceLength>1.1)throw Error("Unexpected Cybertruck source length");
  visual.scaling.setAll(length/sourceLength);
  const fitted=bounds(visual);
  visual.position.set(-(fitted.min.x+fitted.max.x)/2,-fitted.min.y,
   -(fitted.min.z+fitted.max.z)/2);
  visual.computeWorldMatrix(true);
  for(const mesh of fitted.meshes){mesh.isPickable=false;mesh.receiveShadows=false;}
  const descendants=visual.getDescendants(false);
  const wheelNodes=CYBERTRUCK_WHEEL_NODES.map(corner=>{
   const node=descendants.find(n=>n.name===name+":"+corner);
   if(!(node instanceof TransformNode))throw Error("Cybertruck source pivot missing: "+corner);
   node.computeWorldMatrix(true);
   return node;
  });
  const centers=wheelNodes.map(w=>w.getAbsolutePosition().clone());
  const wheelbase=Math.abs((centers[0]!.z+centers[1]!.z-centers[2]!.z-centers[3]!.z)/2);
  const track=Math.abs(centers[0]!.x-centers[1]!.x);
  const frontWheelBounds=bounds(wheelNodes[0]!);
  const radius=(frontWheelBounds.max.y-frontWheelBounds.min.y)/2;
  if(centers[0]!.z<=centers[2]!.z||wheelbase<2||track<1||radius<.2)
   throw Error("Cybertruck source axle geometry or forward axis is invalid");
  const rigs=wheelNodes.map((node,i)=>{
   const steering=new TransformNode(name+":steer:"+CYBERTRUCK_WHEEL_NODES[i],scene);
   steering.parent=anchor;steering.position.copyFrom(centers[i]!);
   steering.rotationQuaternion=Quaternion.Identity();
   const rolling=new TransformNode(name+":roll:"+CYBERTRUCK_WHEEL_NODES[i],scene);
   rolling.parent=steering;rolling.rotationQuaternion=Quaternion.Identity();
   steering.computeWorldMatrix(true);rolling.computeWorldMatrix(true);
   // Keep the complete source wheel (tyre, rim, tread and hub) at this hub.
   node.setParent(rolling);
   return {steering,rolling};
  });
  let disposed=false;
  return {anchor,wheelbase,track,radius,
   setWheelPose(spin,steer){
    const wheelRoll=Quaternion.RotationAxis(RIGHT,spin);
    for(const [i,rig] of rigs.entries()){
     rig.steering.rotationQuaternion=Quaternion.RotationAxis(UP,i<2?steer:0);
     rig.rolling.rotationQuaternion=wheelRoll;
    }
   },
   dispose(){
    if(disposed)return;disposed=true;
    entries.dispose();anchor.dispose(false,false);
   },
  };
 }catch(error){entries.dispose();anchor.dispose(false,false);throw error;}
}
