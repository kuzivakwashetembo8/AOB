import {AnimationGroup,AssetContainer,Color3,MeshBuilder,Scene,SceneLoader,StandardMaterial,TransformNode,Vector3} from "@babylonjs/core";
import {Invasion,type District,type Point,type Gun,type Unit} from "./ual-invasion";

function rig(scene:Scene,asset:AssetContainer,clips:AnimationGroup[],slot:number,material:StandardMaterial){
  const model=asset.instantiateModelsToScene(n=>n,false,{doNotInstantiate:true});
  const body=new TransformNode("ual-invader-"+slot,scene);
  for(const node of model.rootNodes)node.parent=body;
  const nodes=new Map(body.getChildTransformNodes().map(n=>[n.name,n]));
  const mount=nodes.get("WeaponMount");
  for(const mesh of body.getChildMeshes())mesh.isPickable=false;
  const bind=(name:string,legs=false)=>{
    const source=clips.find(g=>g.name===name)!;
    const result=new AnimationGroup("ual-"+name,scene);
    for(const t of source.targetedAnimations){
      const node=nodes.get(t.target.name);
      if(node&&(!legs||/^(thigh|calf|foot|ball)_/.test(node.name)))result.addTargetedAnimation(t.animation,node);
    }
    model.animationGroups.push(result);
    return result;
  };
  const find=(pattern:RegExp)=>model.animationGroups.find(g=>pattern.test(g.name));
  const death=bind("Death01"),aim=find(/^(rifle_aim|Pistol_Aim_Neutral)$/)!;
  const fire=find(/^(rifle_fire|Pistol_Shoot)$/)!;
  const run=find(/^rifle_run$/),walk=find(/^rifle_walk$/);
  const legs=slot>=4||!walk?bind(slot>=4?"flyIdle":"Walk_Loop",true):null;
  if(legs){
    for(const g of [aim,fire]){
      for(const t of [...g.targetedAnimations])if(/^(thigh|calf|foot|ball)_/.test(t.target.name))g.removeTargetedAnimation(t.animation);
    }
  }
  const bolt=MeshBuilder.CreateBox("ual-tracer",{width:.023,height:.023,depth:1},scene);
  bolt.isPickable=false;bolt.material=material;bolt.setEnabled(false);
  let current:AnimationGroup|undefined;
  let shot=0;
  return {
    body,
    shoot(u:Unit,p:Point){
      const from=new Vector3(u.x,u.y+.37,u.z),to=new Vector3(p.x,p.y+.12,p.z);
      const dir=to.subtract(from).normalize();
      from.addInPlace(dir.scale(u.gun==="p19"?.38:.8));
      from.x+=dir.z*.09;from.z-=dir.x*.09;
      bolt.position.copyFrom(Vector3.Center(from,to));
      bolt.scaling.z=Vector3.Distance(from,to);bolt.lookAt(to);shot=.085;
    },
    update(u:Unit,p:Point,dt:number){
      shot-=dt;bolt.setEnabled(shot>0&&u.hp>0);
      body.setEnabled(u.hp>0||u.fall>0);
      if(!body.isEnabled())return;
      const x=p.x-u.x,z=p.z-u.z;
      if(u.hp)body.rotation.y=Math.atan2(x,z);
      const next=!u.hp?death:u.flash>0?fire:u.stride>4&&run?run:u.stride&&walk?walk:aim;
      const weight=Math.hypot(u.x-body.position.x,u.z-body.position.z)>5||!current||current===death&&next!==death?1:Math.min(1,dt*19);
      body.position.x+=(u.x-body.position.x)*weight;
      body.position.z+=(u.z-body.position.z)*weight;
      body.position.y+=(u.y-(u.hp?1.04:.91)-body.position.y)*weight;
      if(next!==current){
        current?.stop();current=next;
        mount?.setEnabled(next!==death);
        next.start(next!==death&&next!==fire);
      }
      if(legs){
        const on=u.hp>0&&(u.air>0||u.stride>0);
        if(on&&!legs.isPlaying)legs.start(true);
        if(!on&&legs.isPlaying){legs.goToFrame(legs.from);legs.stop();}
      }
    },
    dispose(){model.dispose();body.dispose();bolt.dispose();},
  };
}

export async function loadSquad(scene:Scene,clips:AnimationGroup[],world:District,player:()=>Point,
  sound:(gun:Gun| "hit",distance:number)=>void,cancelled:()=>boolean){
  const pool=new Map<Gun,AssetContainer>();
  const rigs:ReturnType<typeof rig>[]=[];
  const tracer=new StandardMaterial("ual-pulse",scene);
  tracer.disableLighting=true;tracer.emissiveColor=new Color3(1,.39,.12);
  const dispose=()=>{
    rigs.forEach(r=>r.dispose());pool.forEach(a=>a.dispose());tracer.dispose();
  };
  try{
    const regular:Gun[]=["m4a1","mpx9","p19"];
    regular.splice(Math.floor(Math.random()*3),1);
    // Sequential decoding bounds peak memory. Four Vespers use a single mesh source.
    for(const gun of ["vesper" as const,...regular]){
      const asset=await SceneLoader.LoadAssetContainerAsync("/GLBs/Characters/Soldiers/","soldier-"+gun+".glb",scene);
      pool.set(gun,asset);
      if(cancelled()){dispose();return;}
      for(const group of [...asset.animationGroups]){
        if(!/^(rifle_(fire|walk|aim|run)|Pistol_(Shoot|Aim_Neutral))$/.test(group.name)){
          asset.animationGroups.splice(asset.animationGroups.indexOf(group),1);
          group.dispose();
        }
      }
    }
    const game=new Invasion(world,player(),regular,(u,p)=>{
      rigs[u.slot]!.shoot(u,p);
      sound(u.gun,Math.hypot(p.x-u.x,p.z-u.z));
    });
    for(const u of game.units)rigs.push(rig(scene,pool.get(u.gun)!,clips,u.slot,tracer));
    return {game,dispose,targets(){
      return game.units.filter(u=>u.hp).map(u=>{
        const {x,y,z}=rigs[u.slot]!.body.position;
        return {id:u.id,x,y:y+.91,z};
      });
    },update(dt:number){
      const p=player();
      game.update(dt,p);
      for(const u of game.units)rigs[u.slot]!.update(u,p,dt);
    }};
  }catch(e){dispose();throw e;}
}
