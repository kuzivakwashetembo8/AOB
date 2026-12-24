/** A draw-call optimization, not a new vehicle model. Keep the source GLB
 * bytes, materials, UVs, triangles, wheel pivots and fit. Only combine opaque
 * static leaves which move together, and only for uniform, non-mirrored
 * transforms relative to a shared rigid root. Blend/animated/mirrored or
 * otherwise unsupported meshes stay on their original path. */
import {Matrix,Mesh,Quaternion,TransformNode,Vector3,VertexData,type AbstractMesh,type Scene} from "@babylonjs/core";

export type FleetBatchCache=Map<string,Mesh>;
const knownKinds=new Set(["position","normal","tangent","uv","uv2","uv3","uv4","uv5","uv6","color"]);
function canBake(matrix:Matrix):boolean{
 if(matrix.determinant()<=0)return false;
 const scale=new Vector3(),rotation=new Quaternion(),position=new Vector3();
 if(!matrix.decompose(scale,rotation,position))return false;
 if(Math.min(scale.x,scale.y,scale.z)<=0||Math.max(Math.abs(scale.x-scale.y),Math.abs(scale.x-scale.z))>Math.max(1,scale.x)*1e-5)return false;
 const composed=Matrix.Compose(scale,rotation,position);
 return matrix.m.every((v,i)=>Math.abs(v-composed.m[i]!)<=1e-5*Math.max(1,Math.abs(v)));
}

export function batchFleetRigidLeaves(scene:Scene,name:string,meshes:readonly AbstractMesh[],
 roots:readonly TransformNode[],cache:FleetBatchCache):{before:number;after:number;triangles:number}{
 const rootIndex=new Map(roots.map((root,index)=>[root,index]));
 const inverses=roots.map(root=>root.computeWorldMatrix(true).clone().invert());
 type Member={mesh:Mesh;relative:Matrix;index:number};
 type Group={root:TransformNode;rootIndex:number;members:Member[]};
 const groups=new Map<string,Group>();
 let before=0,after=0,triangles=0;
 for(const [index,mesh] of meshes.entries()){
  if(mesh.getTotalVertices()<=0)continue;
  before++;after++;triangles+=mesh.getTotalIndices()/3;
  // Multi-material submeshes and blend order are intentionally untouched.
  if(!(mesh instanceof Mesh)||rootIndex.has(mesh)||mesh.instances.length||!mesh.material||mesh.subMeshes.length!==1||mesh.isUnIndexed||
     mesh.skeleton||mesh.morphTargetManager||mesh.animations.length||mesh.getChildren().length||
     mesh.hasVertexAlpha||!mesh.isVisible||mesh.visibility!==1||
     mesh.material.needAlphaBlendingForMesh(mesh)||mesh.material.needAlphaTesting()||
     mesh.getTotalIndices()%3!==0||mesh.subMeshes[0]!.indexStart!==0||
     mesh.subMeshes[0]!.indexCount!==mesh.getTotalIndices())continue;
  const kinds=mesh.getVerticesDataKinds().sort();
  if(!kinds.includes("position")||!kinds.includes("normal")||kinds.some(kind=>!knownKinds.has(kind)))continue;
  let parent=mesh.parent,rigIndex:number|undefined;
  while(parent){rigIndex=rootIndex.get(parent as TransformNode);if(rigIndex!==undefined)break;
   if(parent.animations.length){parent=null;break;}parent=parent.parent;}
  if(rigIndex===undefined||!parent)continue;
  const relative=mesh.computeWorldMatrix(true).multiply(inverses[rigIndex]!);
  if(!canBake(relative))continue;
  const key=[rigIndex,mesh.material.uniqueId,mesh.sideOrientation,mesh.renderingGroupId,kinds.join(",")].join(":");
  let group=groups.get(key);
  if(!group){group={root:roots[rigIndex]!,rootIndex:rigIndex,members:[]};groups.set(key,group);}
  group.members.push({mesh,relative,index});
 }
 for(const group of groups.values()){
  if(group.members.length<2)continue;
  const first=group.members[0]!.mesh;
  // Stable source leaf order, independent of paint-only material variants.
  const key=group.rootIndex+":"+group.members.map(m=>m.index).join(",");
  let template=cache.get(key),view:Mesh|null=null;
  try{
   if(!template){
    const data=group.members.map(({mesh,relative})=>VertexData.ExtractFromMesh(mesh,true,true).transform(relative));
    const merged=data[0]!.merge(data.slice(1),true,true);
    const expected=group.members.reduce((n,m)=>n+m.mesh.getTotalIndices(),0);
    if(merged.indices?.length!==expected)continue;
    template=new Mesh("fleet:rigid-template:"+name+":"+key,scene);
    merged.applyToMesh(template);template.setEnabled(false);
    template.isPickable=false;template.receiveShadows=false;
    cache.set(key,template);
   }
   view=template.clone(name+":rigid-batch:"+key,group.root,true);
   view.material=first.material;view.sideOrientation=first.sideOrientation;
   view.renderingGroupId=first.renderingGroupId;view.isPickable=false;view.receiveShadows=false;
   view.setEnabled(true);
   // All members are clone leaves; the original container and rigid pivot
   // nodes remain intact. Clones of the cached batch share its geometry.
   for(const member of group.members)member.mesh.dispose(true,false);
   after-=group.members.length-1;
  }catch(error){
   // A failed optional batch must not prevent the original car loading.
   view?.dispose(false,false);
   console.warn("Fleet rigid batch skipped",error);
  }
 }
 return {before,after,triangles};
}
