import {describe,it,expect} from "vitest";
import {Mesh,MeshBuilder,NullEngine,PBRMaterial,Scene,TransformNode,Vector3,VertexBuffer} from "@babylonjs/core";
import {batchFleetRigidLeaves,type FleetBatchCache} from "@/game/vehicles/fleet-rigid-batches";

const signature=(meshes:Mesh[])=>meshes.flatMap(mesh=>{
 const positions=mesh.getVerticesData(VertexBuffer.PositionKind)!;
 const uv=mesh.getVerticesData(VertexBuffer.UVKind)!;
 const matrix=mesh.computeWorldMatrix(true),result:string[]=[];
 for(let i=0;i<positions.length;i+=3){
  const p=Vector3.TransformCoordinates(Vector3.FromArray(positions,i),matrix);
  result.push([...p.asArray(),uv[i/3*2]!,uv[i/3*2+1]!].map(n=>Math.round(n*10000)).join(":"));
 }
 return result;
}).sort();

describe("source fidelity rigid batching",()=>{
 it("preserves vertex/UV locations, index count, material and separate wheel motion",()=>{
  const engine=new NullEngine(),scene=new Scene(engine),cache:FleetBatchCache=new Map();
  try{
   const car=new TransformNode("body",scene),wheel=new TransformNode("wheel",scene);wheel.parent=car;
   car.position.set(8,1,-5);car.rotation.y=.6;wheel.position.x=1;
   const opaque=new PBRMaterial("opaque",scene),blend=new PBRMaterial("blend",scene);blend.alpha=.4;
   const make=(name:string,parent:TransformNode,x:number,mat=opaque)=>{
     const mesh=MeshBuilder.CreateBox(name,{size:.4},scene);mesh.parent=parent;mesh.position.x=x;mesh.rotation.y=.2;mesh.material=mat;return mesh;
   };
   const leaves=[make("body-a",car,0),make("body-b",car,1),make("wheel-a",wheel,0),make("wheel-b",wheel,.2),make("transparent",car,0,blend),make("mirror",car,2)];
   leaves[5]!.scaling.x=-1;
   const before=signature(leaves),indices=leaves.reduce((n,m)=>n+m.getTotalIndices(),0);
   const result=batchFleetRigidLeaves(scene,"car",leaves,[car,wheel],cache);
   const rendered=car.getChildMeshes().filter((m):m is Mesh=>m instanceof Mesh&&m.getTotalVertices()>0&&m.isEnabled());
   expect(result).toEqual({before:6,after:4,triangles:indices/3});
   expect(signature(rendered)).toEqual(before);
   expect(rendered.reduce((n,m)=>n+m.getTotalIndices(),0)).toBe(indices);
   expect(rendered.filter(m=>m.name.includes("rigid-batch")).every(m=>m.material===opaque)).toBe(true);
   expect(rendered.some(m=>m.name==="transparent")).toBe(true);
   expect(rendered.some(m=>m.name==="mirror")).toBe(true);
   const wheelMesh=wheel.getChildMeshes()[0]!;const wheelBefore=wheelMesh.computeWorldMatrix(true).clone();
   wheel.rotation.x=.5;
   expect(wheelMesh.computeWorldMatrix(true).equals(wheelBefore)).toBe(false);
   car.dispose();expect([...cache.values()].every(m=>!m.isDisposed()&&!m.isEnabled())).toBe(true);
   for(const template of cache.values())template.dispose();
  }finally{scene.dispose();engine.dispose();}
 });
 it("retains source leaves with live instances and reuses cached batch geometry across block arrivals",()=>{
  const engine=new NullEngine(),scene=new Scene(engine),cache:FleetBatchCache=new Map();
  try{
   const material=new PBRMaterial("paint",scene);
   const create=(name:string)=>{
    const root=new TransformNode(name,scene);
    const leaves=[0,1,2].map(i=>{const mesh=MeshBuilder.CreateBox(name+":"+i,{size:1},scene);mesh.parent=root;mesh.position.x=i;mesh.material=material;return mesh;});
    const instance=leaves[2]!.createInstance(name+":instance");instance.parent=root;
    const result=batchFleetRigidLeaves(scene,name,[...leaves,instance],[root],cache);
    expect(result.before).toBe(4);expect(result.after).toBe(3);
    expect(leaves[2]!.isDisposed()).toBe(false);expect(instance.isDisposed()).toBe(false);
    const batch=root.getChildMeshes().find(m=>m.name.includes("rigid-batch")) as Mesh;
    return {root,batch};
   };
   const first=create("first"),second=create("second");
   expect(first.batch.geometry).toBe(second.batch.geometry);expect(cache.size).toBe(1);
   first.root.dispose();expect(second.batch.isDisposed()).toBe(false);
   second.root.dispose();for(const template of cache.values())template.dispose();
  }finally{scene.dispose();engine.dispose();}
 });

});
