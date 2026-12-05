import {
  Color3, MeshBuilder, SceneLoader, TransformNode, Vector3, type AnimationGroup, type Scene,
} from "@babylonjs/core";
import {CARASPACE_LOT,inCaraspaceTerritory,initialParkingCombatView,withinCaraspaceLotMargin,type ParkingCombatView}
  from "./north-heights-parking-objective";
import {createReeseWeapon001} from "@/game/weapons/gun-runtime-001";
import type {Vec3} from "@/game/physics/rapier-world";

export const CARASPACE_MODEL = "/GLBs/Characters/Caraspace%20Shells.glb";
const maxRange = 65;
const encounterClips=new Set(["Idle","Run","Rifle aim idle","Rifle fire (full auto)",
  "Hit reaction","Death (fall backward)"]);
const animationName=(name:string)=>name.split("/").at(-1)??name;

export function retainParkingEncounterClips<T extends {name:string;dispose():void}>(groups:T[]):void{
  // Drop unused animation groups before Babylon clones their animation tracks.
  for(let i=groups.length-1;i>=0;i--){
    const group=groups[i]!;
    if(encounterClips.has(animationName(group.name)))continue;
    groups.splice(i,1);
    group.dispose();
  }
}

export function combatTargetDistance(origin:Vec3,direction:Vec3,center:Vec3,radius:number) {
  const offset=new Vector3(center.x-origin.x,center.y-origin.y,center.z-origin.z);
  const along=offset.x*direction.x+offset.y*direction.y+offset.z*direction.z;
  const perpendicular=offset.lengthSquared()-along*along;
  if(perpendicular>radius*radius)return Infinity;
  const half=Math.sqrt(radius*radius-perpendicular);
  return along+half<0?Infinity:Math.max(0,along-half);
}

function play(group:AnimationGroup|undefined,loop:boolean) {
  group?.reset();
  group?.start(loop);
}

export async function createParkingCombat(
  scene:Scene,
  ground:(x:number,z:number)=>number,
  obstruction:(from:Vec3,direction:Vec3,range:number)=>number,
  onState:(view:ParkingCombatView)=>void,
  onBurst:(position:Vec3,index:number)=>void,
) {
  const container=await SceneLoader.LoadAssetContainerAsync("",CARASPACE_MODEL,scene);
  if(scene.isDisposed){container.dispose();return null;}
  retainParkingEncounterClips(container.animationGroups);
  const actors=CARASPACE_LOT.stalls.slice(0,4).map((home,index)=>{
    const instance=container.instantiateModelsToScene(name=>`caraspace-${index}/${name}`,false,{doNotInstantiate:true});
    const root=new TransformNode(`caraspace-anchor-${index}`,scene);
    for(const node of instance.rootNodes)node.parent=root;
    const hand=root.getChildTransformNodes().find(node=>node.name.endsWith("/RightHand"));
    const rifle=hand?createReeseWeapon001(scene,"m4a1"):null;
    if(rifle&&hand){
      rifle.parent=root;
      rifle.setEnabled(true);
    }
    root.position.set(home.x,ground(home.x,home.z),home.z);
    root.rotation.y=home.yaw;
    const clips=new Map(instance.animationGroups.map(group=>[animationName(group.name),group]));
    const actor={instance,root,home,clips,hand,rifle,clip:"",health:100,cooldown:.35+index*.22,shots:0};
    return actor;
  });
  let view={...initialParkingCombatView};
  let resident=false;
  let settled=true;
  const effects: {mesh:ReturnType<typeof MeshBuilder.CreateLines>;life:number}[]=[];
  let effectIndex=0;
  const friendlyColor=new Color3(1,.79,.35);
  const hostileColor=new Color3(1,.24,.13);
  const wallColor=new Color3(1,.92,.72);
  const notify=(next:ParkingCombatView)=>{
    if(next.health===view.health&&next.remaining===view.remaining&&next.phase===view.phase)return;
    view=next;onState({...view});
  };
  type Actor=(typeof actors)[number];
  function animate(actor:Actor,name:string,loop=true){
    if(actor.clip===name)return;
    actor.clips.get(actor.clip)?.stop();
    actor.clip=name;
    const group=actor.clips.get(name);
    play(group,loop);
    if(name==="Idle"||name==="Rifle aim idle"){
      // A ready stance is static. Sample it once and release its animated tracks.
      group?.goToFrame(group.from);
      group?.stop(true);
      updateRifle(actor);
    }
  }
  function flash(points:Vector3[],color:Color3,life:number){
    const existing=effects[effectIndex];
    if(existing){
      MeshBuilder.CreateLines("parking-combat-line",{points,instance:existing.mesh},scene);
      existing.mesh.color.copyFrom(color);
      existing.mesh.setEnabled(true);
      existing.life=life;
    }else{
      const mesh=MeshBuilder.CreateLines("parking-combat-line",{points,updatable:true},scene);
      mesh.color.copyFrom(color);
      mesh.isPickable=false;
      effects.push({mesh,life});
    }
    effectIndex=(effectIndex+1)%24;
  }
  function trace(origin:Vec3,direction:Vector3,distance:number,enemy:boolean){
    if(distance<.3)return;
    const start=new Vector3(origin.x,origin.y,origin.z);
    flash([start.add(direction.scale(Math.min(.5,distance))),start.add(direction.scale(distance))],
      enemy?hostileColor:friendlyColor,.045);
  }
  function updateRifle(actor:Actor){
    if(!actor.hand||!actor.rifle||!actor.rifle.isEnabled())return;
    const hand=actor.hand.getAbsolutePosition();
    const yaw=actor.root.rotation.y;
    const x=hand.x-actor.root.position.x,z=hand.z-actor.root.position.z;
    const sine=Math.sin(yaw),cosine=Math.cos(yaw);
    actor.rifle.position.set(x*cosine-z*sine,hand.y-actor.root.position.y+.035,x*sine+z*cosine+.1);
  }
  function move(actor:Actor,target:Vec3,dt:number){
    const position=actor.root.position;
    const dx=target.x-position.x,dz=target.z-position.z,distance=Math.hypot(dx,dz);
    if(distance<.65){animate(actor,"Idle");return;}
    const direction=new Vector3(dx/distance,0,dz/distance);
    const step=Math.min(distance,3.2*dt);
    const eye={x:position.x,y:position.y+.65,z:position.z};
    if(obstruction(eye,direction,step+.35)<step+.34){animate(actor,"Rifle aim idle");return;}
    position.addInPlace(direction.scale(step));
    position.y=ground(position.x,position.z);
    actor.root.rotation.y=Math.atan2(dx,dz);
    animate(actor,"Run");
  }
  function reset(){
    settled=true;
    for(const actor of actors){
      actor.root.setEnabled(resident);
      actor.root.position.set(actor.home.x,ground(actor.home.x,actor.home.z),actor.home.z);
      actor.root.rotation.y=actor.home.yaw;
      actor.health=100;actor.shots=0;actor.cooldown=.6;
      actor.rifle?.setEnabled(true);
      animate(actor,"Idle");
      updateRifle(actor);
    }
    for(const effect of effects){effect.life=0;effect.mesh.setEnabled(false);}
    effectIndex=0;
    notify({...initialParkingCombatView});
  }
  reset();
  return {
    get down(){return view.phase==="down";},
    get workload(){return {
      resident:resident?actors.length:0,
      animated:resident?actors.filter(actor=>actor.clips.get(actor.clip)?.isPlaying).length:0,
      groups:actors.reduce((count,actor)=>count+actor.clips.size,0),
    };},
    reset,
    update(dt:number,player:Vec3|null){
      for(const effect of effects){
        if(effect.life<=0)continue;
        effect.life-=dt;
        if(effect.life<=0)effect.mesh.setEnabled(false);
      }
      if(!player||view.phase==="down")return;
      const near=withinCaraspaceLotMargin(player,resident?38:30);
      if(near!==resident){
        resident=near;
        for(const actor of actors){
          actor.root.setEnabled(resident);
          if(!resident){
            actor.clips.get(actor.clip)?.stop(true);
            actor.clip="";
            if(actor.health>0){
              actor.root.position.set(actor.home.x,ground(actor.home.x,actor.home.z),actor.home.z);
              actor.root.rotation.y=actor.home.yaw;
              actor.shots=0;
              actor.cooldown=.6;
            }
          }else if(actor.health>0){
            animate(actor,"Idle");
            updateRifle(actor);
          }
        }
        settled=true;
      }
      if(view.phase==="engaged"&&!inCaraspaceTerritory(player,true))notify({...view,phase:"approach"});
      if(!resident||view.phase==="cleared")return;
      if(view.phase==="approach"&&inCaraspaceTerritory(player)){
        settled=false;
        notify({...view,phase:"engaged"});
      }
      if(view.phase==="approach"&&settled)return;
      let returning=false;
      for(const [index,actor] of actors.entries()){
        if(actor.health<=0)continue;
        if(actor.clips.get(actor.clip)?.isPlaying)updateRifle(actor);
        const home={...actor.home,y:ground(actor.home.x,actor.home.z)};
        if(view.phase!=="engaged"){
          const position=actor.root.position;
          if(Math.hypot(position.x-home.x,position.z-home.z)>.65)returning=true;
          actor.shots=0;actor.cooldown=.55+index*.18;move(actor,home,dt);continue;
        }
        const muzzle=actor.rifle?.metadata?.muzzle as number[]|undefined;
        const origin=actor.rifle&&muzzle
          ?Vector3.TransformCoordinates(new Vector3(muzzle[0],muzzle[1],muzzle[2]),actor.rifle.computeWorldMatrix(true))
          :actor.root.position.add(new Vector3(0,1.35,0));
        const offset=new Vector3(player.x-origin.x,player.y+.25-origin.y,player.z-origin.z);
        const distance=offset.length();
        const direction=offset.normalize();
        actor.cooldown-=dt;
        if(actor.shots===0&&(distance>16||obstruction(origin,direction,distance)<distance-.25)){
          move(actor,player,dt);continue;
        }
        actor.root.rotation.y=Math.atan2(direction.x,direction.z);
        if(actor.cooldown>0){animate(actor,actor.shots?"Rifle fire (full auto)":"Rifle aim idle");continue;}
        if(actor.shots===0){actor.shots=4;onBurst(origin,index);}
        const wall=obstruction(origin,direction,Math.min(distance,maxRange));
        trace(origin,direction,wall,true);
        if(distance<maxRange&&wall>=distance-.2){
          const health=Math.max(0,view.health-4);
          notify({...view,health,phase:health===0?"down":"engaged"});
        }
        actor.shots--;
        actor.cooldown=actor.shots?.1:1.6+index*.22;
        animate(actor,"Rifle fire (full auto)");
        if(view.health===0)break;
      }
      if(view.phase==="approach"&&!returning)settled=true;
    },
    shoot(origin:Vec3,heading:Vector3,damage:number){
      if(view.phase==="down"||view.phase==="cleared")return;
      const direction=heading.normalizeToNew();
      let distance=obstruction(origin,direction,maxRange);
      let hit:Actor|undefined;
      if(view.phase==="engaged"){
        for(const actor of actors){
          if(actor.health<=0)continue;
          const p=actor.root.position;
          const target=Math.min(...[.48,.99,1.48].map(y=>
            combatTargetDistance(origin,direction,{x:p.x,y:p.y+y,z:p.z},.36)));
          if(target<distance){distance=target;hit=actor;}
        }
      }
      trace(origin,direction,distance,false);
      if(distance<maxRange){
        flash([
          new Vector3(origin.x,origin.y,origin.z).add(direction.scale(Math.max(0,distance-.08))),
          new Vector3(origin.x,origin.y+.12,origin.z).add(direction.scale(distance)),
        ],hit?hostileColor:wallColor,.1);
      }
      if(!hit)return;
      hit.health=Math.max(0,hit.health-damage);
      if(hit.health>0){animate(hit,"Hit reaction",false);return;}
      animate(hit,"Death (fall backward)",false);
      hit.rifle?.setEnabled(false);
      const remaining=view.remaining-1;
      notify({...view,remaining,phase:remaining===0?"cleared":"engaged"});
    },
    dispose(){
      for(const effect of effects)effect.mesh.dispose();
      for(const actor of actors){actor.instance.dispose();actor.root.dispose();}
      container.dispose();
    },
  };
}
