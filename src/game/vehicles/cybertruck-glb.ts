import {createTrafficShell,useTrafficShell} from "./traffic-shell";
/** Direct source GLB fleet: shared geometry and paint-only material variants. */
import {
 AssetContainer,Color3,DynamicTexture,Matrix,PBRMaterial,Quaternion,Scene,Texture,
 TransformNode,Vector3,loadAssetContainerAsync,
} from "@babylonjs/core";

import {batchFleetRigidLeaves,type FleetBatchCache} from "./fleet-rigid-batches";
import {type FleetVehicle, FLEET_VEHICLES} from "./nh-fleet-vehicles";
import type {RealLoadingLedger} from "@/lib/real-loading-ledger";
export const CYBERTRUCK_GLB="/GLBs/Cars/AOB_Cybertruck.glb";
export const CYBERTRUCK_WHEEL_NODES=[
 "Front_Left_Wheel","Front_Right_Wheel","Back_Left_Wheel","Back_Right_Wheel",
] as const;

export async function loadFleetGlb(scene:Scene,model:FleetVehicle,audit?:RealLoadingLedger):Promise<AssetContainer>{
 await import("@babylonjs/loaders/glTF");
 const importId="fleet:import:"+model.id;
 audit?.start(importId,model.name+" · GLB container import","asset","Includes resource transfer, parsing and loader decode; GPU completion not implied");
 let container:AssetContainer;
 try{container=await loadAssetContainerAsync(model.asset,scene);audit?.finish(importId,undefined,model.bytes);}
 catch(error){audit?.fail(importId,error);throw error;}
 if(scene.isDisposed)return container;
 const materialId="fleet:materials:"+model.id;
 audit?.start(materialId,model.name+" · source material preparation","asset");
 try{
  // The existing North Heights scene has no PBR IBL. Give only these source
  // materials a small, local sky/ground reflection, not a scene-wide change.
  if(!scene.environmentTexture){
   const reflection=new DynamicTexture("fleet:sky-reflection",{width:128,height:64},scene,true);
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
  audit?.finish(materialId);
  return container;
 }catch(error){audit?.fail(materialId,error);container.dispose();throw error;}
}

export type FleetSources=Map<string,AssetContainer>;
const shellData=new WeakMap<AssetContainer,ArrayBuffer>();
const paintVariants=new WeakMap<AssetContainer,Map<string,PBRMaterial>>();
const rigidBatches=new WeakMap<AssetContainer,FleetBatchCache>();
export function disposeFleetSource(source:AssetContainer){
 for(const material of paintVariants.get(source)?.values()??[])material.dispose(false,false);
 paintVariants.delete(source);shellData.delete(source);
 for(const template of rigidBatches.get(source)?.values()??[])template.dispose(false,false);
 rigidBatches.delete(source);source.dispose();
}
/** The production/gallery path always reads the exact authored assets.
 * Explicit mobile-budget previews read source-derived variants from prebuild. */
export async function loadFleetSources(scene:Scene,audit?:RealLoadingLedger,mobileBudget=false,trafficShells=false):Promise<FleetSources>{
 const sources:FleetSources=new Map();
 try{
  const variants=new Map<string,{sourceHash:string;bytes:number;shell?:{file:string}}>();
  if(mobileBudget){
   const response=await fetch("/GLBs/PerformanceFleet/manifest.json");
   if(!response.ok)throw Error("Mobile fleet manifest unavailable");
   const manifest=await response.json();
   if(manifest.schema!=="nh-mobile-fleet-v1"||!Array.isArray(manifest.models))throw Error("Invalid mobile fleet manifest");
   for(const row of manifest.models)variants.set(row.id,row);
   for(const model of FLEET_VEHICLES){
    const row=variants.get(model.id);
    if(!row||row.sourceHash!==model.sha256||!Number.isSafeInteger(row.bytes)||row.bytes<=0)
      throw Error("Mobile fleet source verification failed: "+model.id);
   }
  }
  // Sequential loads bound decoder/texture peak memory on mobile.
  for(const model of FLEET_VEHICLES){
   if(scene.isDisposed)throw Error("Fleet scene disposed");
   const variant=variants.get(model.id);
   const selected=variant?{...model,asset:"/GLBs/PerformanceFleet/"+model.id+".glb",bytes:variant.bytes}:model;
   const source=await loadFleetGlb(scene,selected,audit);
   if(scene.isDisposed){source.dispose();throw Error("Fleet scene disposed");}
   sources.set(model.id,source);
   if(trafficShells&&variant?.shell){
    try{
     const response=await fetch("/GLBs/PerformanceFleet/"+variant.shell.file);
     if(!response.ok)throw Error("Traffic mesh "+response.status);
     shellData.set(source,await response.arrayBuffer());
    }catch(error){console.warn("Keeping detailed car",model.id,error);}
   }
  }
  return sources;
 }catch(error){for(const source of sources.values())disposeFleetSource(source);throw error;}
}
export type CybertruckView={
 anchor:TransformNode;
 wheelbase:number;track:number;radius:number;
 setDistance?:(distance:number,pinned:boolean)=>boolean;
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

/** Fit the unmodified source GLB with measured scale, yaw and contact offset.
 * Preserve every authored mesh, hierarchy, local material and UV. Original
 * independently authored wheels rotate within their existing hierarchy:
 * conjugate the hub-space motion through the original parent transform,
 * instead of flattening or reparenting a mirrored glTF subtree.
 * Combined wheel geometry intentionally stays static during visual acceptance. */
export function instantiateFleetVehicle(
 scene:Scene,source:AssetContainer,name:string,model:FleetVehicle,paint:string,
 optimizeDraws=false,
):CybertruckView{
 if(!Number.isFinite(model.sourceScale)||model.sourceScale<=0)throw Error("Invalid source fit: "+model.id);
 const entries=source.instantiateModelsToScene(n=>name+":"+n,false,{doNotInstantiate:true});
 const anchor=new TransformNode(name,scene);
 const visual=new TransformNode(name+":fit",scene);
 visual.parent=anchor;
 try{
  for(const root of entries.rootNodes)root.parent=visual;
  visual.scaling.setAll(model.sourceScale);
  visual.rotation.y=model.sourceYaw;
  visual.position.set(model.sourceOffset[0]!,model.sourceOffset[1]!,model.sourceOffset[2]!);
  visual.computeWorldMatrix(true);
  const fitted=bounds(visual);
  for(const mesh of fitted.meshes){
   mesh.isPickable=false;mesh.receiveShadows=false;
   const material=mesh.material;
   // Preserve the original default, and never tint texture-atlas materials.
   if(paint!=="source"&&material instanceof PBRMaterial&&
     !material.albedoTexture&&model.paintMaterials.includes(material.name)){
    let variants=paintVariants.get(source);if(!variants){variants=new Map();paintVariants.set(source,variants);}
    const key=material.uniqueId+":"+paint;let variant=variants.get(key);
    if(!variant){
      variant=material.clone(model.id+":paint:"+paint);
      // Babylon clones the dynamic reflection as a blank, unready texture.
      // The source owns the uploaded sky and disposes it after all paints.
      const sky=material.reflectionTexture;
      if(sky instanceof DynamicTexture&&variant.reflectionTexture!==sky){
        const blank=variant.reflectionTexture;
        variant.reflectionTexture=sky;
        blank?.dispose();
      }
      variant.albedoColor=Color3.FromHexString(paint).toLinearSpace();
      variants.set(key,variant);
    }
    mesh.material=variant;
   }
  }
  const descendants=visual.getDescendants(false);
  const rigs=model.sourceWheelNodes.map((sourceName,i)=>{
   const node=descendants.find(n=>n.name===name+":"+sourceName);
   if(!(node instanceof TransformNode)||!node.parent)
    throw Error("Source wheel pivot missing: "+model.id+" "+sourceName);
   node.computeWorldMatrix(true);
   const center=model.wheelCenters[i]!;
   const cx=center[0]!,cy=center[1]!,cz=center[2]!;
   const parentWorld=node.parent.getWorldMatrix().clone();
   const before=node.getWorldMatrix().multiply(Matrix.Translation(-cx,-cy,-cz));
   const after=Matrix.Translation(cx,cy,cz).multiply(parentWorld.invert());
   const rotation=node.rotationQuaternion?.clone()??Quaternion.FromEulerAngles(
     node.rotation.x,node.rotation.y,node.rotation.z);
   node.rotationQuaternion=rotation.clone();
   return {node,before,after,restPosition:node.position.clone(),
    restScale:node.scaling.clone(),restRotation:rotation,
    roll:Matrix.Identity(),yaw:Matrix.Identity(),a:Matrix.Identity(),b:Matrix.Identity()};
  });
  // No asset conversion: only compatible rigid opaque leaves are batched
  // after the exact source fit and wheel pivots have been established.
  if(optimizeDraws&&source.animationGroups.length===0){
   let cache=rigidBatches.get(source);const firstBatch=!cache;
   if(!cache){cache=new Map();rigidBatches.set(source,cache);}
   const roots=[...entries.rootNodes.filter((node):node is TransformNode=>node instanceof TransformNode),...rigs.map(rig=>rig.node)];
   const result=batchFleetRigidLeaves(scene,name,fitted.meshes,roots,cache);
   if(firstBatch)console.info("[FLEET-RIGID-BATCH]",model.id,result);
  }
  const data=shellData.get(source),root=entries.rootNodes[0];
  let shell:ReturnType<typeof createTrafficShell>|undefined,far=false;
  if(data&&entries.rootNodes.length===1&&root instanceof TransformNode){
   try{shell=createTrafficShell(data,paint,root);}
   catch(error){console.warn("Detailed car fallback",model.id,error);}
  }
  let disposed=false;
  let lastSpin=NaN,lastSteer=NaN;
  return {anchor,wheelbase:model.wheelbase,track:model.track,radius:model.radii[0]!,
   setDistance(distance,pinned){
    if(!shell||!root)return false;
    const next=useTrafficShell(distance,far,pinned);
    if(next!==far){
     far=next;
     root.setEnabled(!far);
     shell.setEnabled(far);
    }
    return far;
   },
   setWheelPose(spin,steer){
    if(spin===lastSpin&&steer===lastSteer)return;
    lastSpin=spin;lastSteer=steer;
    for(const [i,rig] of rigs.entries()){
     const frontSteer=i<2?steer:0;
     // The zero pose is exactly the authored local transform, not a matrix
     // decomposition. Preserve the source bind pose and negative scale.
     if(spin===0&&frontSteer===0){
      rig.node.position.copyFrom(rig.restPosition);rig.node.scaling.copyFrom(rig.restScale);
      rig.node.rotationQuaternion!.copyFrom(rig.restRotation);continue;
     }
     Matrix.RotationXToRef(spin*model.radii[0]!/model.radii[i]!,rig.roll);
     Matrix.RotationYToRef(frontSteer,rig.yaw);
     rig.before.multiplyToRef(rig.roll,rig.a);
     rig.a.multiplyToRef(rig.yaw,rig.b);
     rig.b.multiplyToRef(rig.after,rig.a);
     rig.a.decompose(rig.node.scaling,rig.node.rotationQuaternion!,rig.node.position);
    }
   },
   dispose(){
    if(disposed)return;disposed=true;
    shell?.dispose(false,true);entries.dispose();anchor.dispose(false,false);
   },
  };
 }catch(error){entries.dispose();anchor.dispose(false,false);throw error;}
}
