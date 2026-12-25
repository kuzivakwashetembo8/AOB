import { type AbstractMesh, Color3, Constants, Mesh, PointLight, StandardMaterial, Vector3, VertexData, type Scene } from "@babylonjs/core";

// Separate the barrel flare from the five-metre environmental light.
export function createReeseMuzzleSpark010(scene:Scene, tip?:()=>Vector3|null) {
  const flash=new Mesh("lms-muzzle-flare",scene);
  const material=new StandardMaterial("lms-muzzle-ember",scene);
  material.disableLighting=true;
  material.emissiveColor=Color3.White();
  material.backFaceCulling=false;
  material.disableDepthWrite=true;
  material.alphaMode=Constants.ALPHA_ADD;
  flash.material=material;
  flash.isPickable=false;
  flash.hasVertexAlpha=true;
  flash.billboardMode=Mesh.BILLBOARDMODE_ALL;
  const data=new VertexData();
  const positions=[0,0,0],colors=[1,.97,.8,1],indices:number[]=[];
  const segments=24;
  for(let i=0;i<segments;i++){
    const a=i*Math.PI*2/segments;
    const radius=i%2?.36:i%4?.67:1;
    positions.push(radius*Math.cos(a),radius*Math.sin(a),0);
    colors.push(1,.31,.035,0);
    indices.push(0,i+1,(i+1)%segments+1);
  }
  data.positions=positions;data.colors=colors;data.indices=indices;
  data.applyToMesh(flash);
  const light=new PointLight("lms-muzzle-flash-light",Vector3.Zero(),scene);
  light.diffuse=new Color3(1,.58,.28);
  light.specular=new Color3(1,.72,.42);
  light.range=5;
  light.intensity=0;
  let age=0,size=0,peak=0,emitted=0,closed=false,shown=false;
  const clear=()=>{flash.setEnabled(false);light.intensity=0;peak=0;};
  clear();
  const observer=scene.onBeforeRenderObservable.add(()=>{
    if(!peak)return;
    const point=tip?.();
    if(point)flash.position.copyFrom(point);
    light.position.copyFrom(flash.position);
    shown=true;
  });
  return {
    excludeWeapon(meshes:AbstractMesh[]){
      light.excludedMeshes.push(...meshes);
    },
    emit(origin:Vector3,weapon:string){
      if(closed)return;
      emitted++;age=0;shown=false;
      size=weapon==="m4a1"?.105:weapon==="mpx9"?.078:.062;
      flash.position.copyFrom(origin);
      flash.scaling.setAll(size);
      peak=weapon==="m4a1"?200:weapon==="mpx9"?135:100;
      light.position.copyFrom(origin);
      light.intensity=peak;
      material.alpha=.98;
      flash.setEnabled(true);
    },
    update(dt:number){
      if(closed||!shown||!peak)return;
      age+=Math.max(0,dt);
      if(age>=.09){clear();return;}
      light.intensity=peak*Math.exp(-16*age)*(1-(age/.09)**2);
      if(age>=.058){flash.setEnabled(false);return;}
      const fade=1-age/.058;
      material.alpha=.98*fade;
      flash.scaling.setAll(size*(.55+.45*fade));
    },
    clear,
    get emitted(){return emitted;},
    dispose(){
      if(closed)return;
      closed=true;scene.onBeforeRenderObservable.remove(observer);
      light.dispose();flash.dispose();material.dispose();
    },
  };
}
