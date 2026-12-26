/** PED-002 / GTD-WORLD-OPT-012 Stage 2: player-centred character residency.
 * Logical pedestrian simulation remains authoritative and independent of GLBs.
 * Unique appearances stream through bounded loads, pooled rigs, and an LRU. */
import {AbstractMesh,AnimationGroup,AssetContainer,InstantiatedEntries,Scene,SceneLoader,TransformNode,Vector3} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import type {NorthHeightsPedestrianSimulator001,PedAgent001,PedState001} from "./north-heights-pedestrian-simulator-001";
import {northHeightsPedestrianSurfaceOffset001} from "./north-heights-pedestrian-surface-001";
import {PED002_NPC_FILES,PED002_NPC_BYTES,PED002_NPC_TOTAL_BYTES,ped002FileForAppearance} from "./north-heights-pedestrian-asset-manifest-002";
// Preserve existing exports for diagnostics and regression tests.
export const PED001_OPTIMIZED_FILES=PED002_NPC_FILES;
export const PED001_OPTIMIZED_SOURCE_BYTES=PED002_NPC_BYTES;
export const PED001_OPTIMIZED_TOTAL_BYTES=PED002_NPC_TOTAL_BYTES;
import {FootstepClock} from "../audio/character/footstep-clock";
type Clip="walkingWave"|NonNullable<NonNullable<PedAgent001["reaction"]>["pose"]>|"idle"|"walk"|"run";
type PlayerPoint=Readonly<{x:number;z:number}>;
type Slot={
 appearance:number;anchor:TransformNode;model:TransformNode;
 entries:InstantiatedEntries;groups:AnimationGroup[];clip:Clip|null;
 restHeight:number;clock:FootstepClock;playing?:AnimationGroup|undefined;assigned:string|null;phase:number;
};
const angleDelta=(a:number,b:number)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
/** Planar player-distance envelope. Camera/frustum state is deliberately absent.
 * Active rigs use the larger exit radius to prevent boundary load churn. */
export function pedestrianCharacterEligible001(
 a:Pick<PedAgent001,"x"|"z"|"state">,point:PlayerPoint,
 active:boolean,mobile:boolean,
){
 if(a.state==="inside")return false;
 const d2=(a.x-point.x)**2+(a.z-point.z)**2;
 const radius=mobile?(active?170:105):(active?205:135);
 return d2<=radius*radius;
}
/** Waiting/crossing pedestrians are presented before ordinary walkers. */
export function pedestrianCharacterPriority001(state:PedState001):number{
 return state==="cross"||state==="wait"?0:1;
}
export function pedestrianCharacterClip001(state:PedState001):Clip{
 return state==="wait"?"idle":"walk";
}
export interface PedestrianCharacterRenderer001{
 readonly ready:boolean;readonly active:number;readonly pooled:number;
 readonly skeletons:number;readonly loadedAppearances:number;
 readonly failedAppearances:number;readonly pendingAppearances:number;
 readonly evictedAppearances:number;readonly lastUpdateMs:number;
 prepareAppearance:(id:number)=>"pending"|"ready"|"failed";
 isPresented:(id:string)=>boolean;
 update:(sim:NorthHeightsPedestrianSimulator001,playerPosition:PlayerPoint|null)=>void;
 dispose:()=>void;
}
export async function loadNorthHeightsPedestrianCharacters001(
 scene:Scene,ground:(x:number,z:number)=>number,mobile:boolean,
 report?:(message:string)=>void,isClosed?:()=>boolean,blockLocal=false,
 library:readonly AnimationGroup[]=[],
 step?:(a:PedAgent001,side:number,running:boolean,y:number)=>void,
):Promise<PedestrianCharacterRenderer001>{
 const containers=new Map<number,AssetContainer>();
 const pool:Slot[]=[];
 const assigned=new Map<string,Slot>();
 const pending=new Set<number>();
 const failed=new Set<number>();
 const lastUsed=new Map<number,number>();
 const maxInactiveAssets=blockLocal?(mobile?4:8):(mobile?12:24);
 const maxConcurrentLoads=mobile?1:2;
 const maxActivationsPerFrame=mobile?1:2;
 const maxReleasesPerFrame=mobile?2:4;
 let disposed=false,createdSkeletons=0,frame=0,evicted=0,lastUpdateMs=0;
 let lastValidCentre:PlayerPoint|null=null,lastValidCentreAt=0;
 const cancelled=()=>disposed||!!isClosed?.();
 const release=(slot:Slot)=>{
   if(slot.assigned)assigned.delete(slot.assigned);
   slot.assigned=null;
   slot.groups.forEach(g=>g.stop());
   slot.clock.reset();slot.clip=null;slot.anchor.setEnabled(false);
 };
 const discardAsset=(id:number)=>{
   // Never evict an appearance whose character remains resident.
   if(pool.some(p=>p.appearance===id&&p.assigned!==null))return;
   for(let i=pool.length-1;i>=0;i--){
     const slot=pool[i]!;
     if(slot.appearance!==id)continue;
     createdSkeletons=Math.max(0,createdSkeletons-slot.entries.skeletons.length);
     slot.groups.forEach(g=>g.stop());
     slot.entries.dispose();slot.anchor.dispose(false,false);
     pool.splice(i,1);
   }
   if(containers.has(id))evicted++;
   containers.get(id)?.dispose();containers.delete(id);lastUsed.delete(id);
 };
 const prune=()=>{
   const inactive=[...containers.keys()].filter(id=>!pool.some(p=>p.appearance===id&&p.assigned!==null));
   inactive.sort((a,b)=>(lastUsed.get(a)??0)-(lastUsed.get(b)??0));
   for(let i=0;i<inactive.length-maxInactiveAssets;i++)discardAsset(inactive[i]!);
 };
 const dispose=()=>{
   if(disposed)return;
   disposed=true;
   for(const slot of pool){
     slot.groups.forEach(g=>g.stop());
     slot.entries.dispose();slot.anchor.dispose(false,false);
   }
   pool.length=0;assigned.clear();
   for(const container of containers.values())container.dispose();
   containers.clear();lastUsed.clear();pending.clear();failed.clear();
   lastValidCentre=null;
 };
 const createSlot=(appearance:number):Slot=>{
   const container=containers.get(appearance);
   if(!container)throw Error("PED-001 missing optimized appearance "+appearance);
   const entries=container.instantiateModelsToScene(
     name=>"ped001-"+appearance+"-"+name,false,{doNotInstantiate:true});
   const anchor=new TransformNode("ped001-anchor-"+appearance+"-"+pool.length,scene);
   const model=new TransformNode("ped001-model-"+appearance+"-"+pool.length,scene);
   model.parent=anchor;
   try{
     entries.rootNodes.forEach(root=>{root.parent=model;});
     const meshes:AbstractMesh[]=[];
     for(const root of entries.rootNodes){
       if(root instanceof AbstractMesh&&root.getTotalVertices()>0)meshes.push(root);
       for(const mesh of root.getChildMeshes(false))
         if(mesh.getTotalVertices()>0)meshes.push(mesh);
     }
     if(!meshes.length)throw Error("PED-001 optimized GLB has no geometry: "+appearance);
     const min=new Vector3(Infinity,Infinity,Infinity);
     const max=new Vector3(-Infinity,-Infinity,-Infinity);
     for(const mesh of meshes){
       mesh.isPickable=false;mesh.checkCollisions=false;mesh.receiveShadows=false;
       mesh.computeWorldMatrix(true);
       const box=mesh.getBoundingInfo().boundingBox;
       min.minimizeInPlace(box.minimumWorld);max.maximizeInPlace(box.maximumWorld);
     }
     const height=max.y-min.y;
     if(!Number.isFinite(height)||height<.1)
       throw Error("PED-001 optimized GLB invalid height: "+appearance);
     const scale=height<1.25||height>2.25?1.75/height:1;
     model.scaling.setAll(scale);
     model.position.set(-(min.x+max.x)*.5*scale,-min.y*scale+.03,
       -(min.z+max.z)*.5*scale);
     const groups=entries.animationGroups;
     if(!groups.some(g=>/idle/i.test(g.name))||
        !groups.some(g=>/walk/i.test(g.name))||
        entries.skeletons.length<1)
       throw Error("PED-001 optimized GLB missing Idle/Walk or skeleton: "+appearance);
     const slot:Slot={appearance,anchor,model,entries,groups,clip:null,
       restHeight:groups.find(g=>/walk/i.test(g.name))?.targetedAnimations.find(t=>t.animation.targetProperty==="position")?.target.position.y??1,clock:new FootstepClock(),assigned:null,phase:((pool.length*47)%97)/97};
     groups.forEach(g=>g.stop());
     anchor.setEnabled(false);
     pool.push(slot);
     createdSkeletons+=entries.skeletons.length;
     return slot;
   }catch(error){
     entries.dispose();anchor.dispose(false,false);
     throw error;
   }
 };
 const play=(slot:Slot,clip:Clip)=>{
   if(slot.clip===clip)return;
   if(slot.clip==="walkingWave")slot.groups.find(g=>g.name==="moving-arms")?.stop();
   slot.playing?.stop();slot.clock.reset();
   const loop=clip==="walkingWave"||clip==="idle"||clip==="walk"||clip==="run";
   let group=slot.groups.find(g=>g.name===clip||(g.name!=="walkingWave"&&g.name.toLowerCase().endsWith(clip.toLowerCase())));
   if(clip==="walkingWave"){
     const walk=slot.groups.find(g=>/walk$/i.test(g.name));
     const source=library.find(g=>g.name==="Wave");
     if(!group&&walk&&source){
       const arms=bindPedestrianPose(scene,source,walk,slot.restHeight);
       arms.name="moving-arms";
       const upper=/shoulder|arm|hand|thumb|index|middle|ring|pinky/i;
       for(const t of [...arms.targetedAnimations])if(!upper.test(t.target.name))arms.removeTargetedAnimation(t.animation);
       group=new AnimationGroup("walkingWave",scene);
       for(const t of walk.targetedAnimations)if(!upper.test(t.target.name))group.addTargetedAnimation(t.animation,t.target);
       slot.groups.push(group,arms);
     }
     group??=walk;
     slot.groups.find(g=>g.name==="moving-arms")?.start(false);
   }
   if(!group&&!loop){
     const source=library.find(g=>g.name===clip);
     const walk=slot.groups.find(g=>/walk/i.test(g.name));
     if(source&&walk){
       group=bindPedestrianPose(scene,source,walk,slot.restHeight);
       slot.groups.push(group);
     }
   }
   group??=slot.groups.find(g=>/idle/i.test(g.name));
   if(group){
     group.start(loop,1,group.from,group.to,false);
     if(loop)group.goToFrame(group.from+(group.to-group.from)*slot.phase);
   }
   slot.playing=group;
   slot.clip=clip;
 };
 const requestAsset=(appearance:number)=>{
   if(cancelled()||containers.has(appearance)||pending.has(appearance)||failed.has(appearance)||
      pending.size>=maxConcurrentLoads)return;
   const file=ped002FileForAppearance(appearance);
   if(!file){failed.add(appearance);return;}
   pending.add(appearance);
   // Never block the render loop; logical routes are unaffected by load failure.
   void SceneLoader.LoadAssetContainerAsync("/GLBs/Characters/",file,scene)
     .then(container=>{
       pending.delete(appearance);
       if(cancelled()){container.dispose();return;}
       containers.set(appearance,container);
       lastUsed.set(appearance,frame);
       prune();
     })
     .catch(error=>{
       pending.delete(appearance);
       if(cancelled())return;
       failed.add(appearance);
       report?.("NPC "+String(appearance).padStart(3,"0")+" unavailable; model remains absent");
       console.warn("[PED-002] NPC appearance failed to load",appearance,error);
     });
 };
 /** Validate both asset and pooled rig before a local logical actor may spawn.
  * The caller requests at most one pending appearance at a time. */
 const prepareAppearance=(appearance:number):"pending"|"ready"|"failed"=>{
   if(cancelled()||failed.has(appearance))return "failed";
   if(!containers.has(appearance)){requestAsset(appearance);return "pending";}
   lastUsed.set(appearance,frame);
   if(pool.some(slot=>slot.appearance===appearance&&slot.assigned===null))return "ready";
   // A live duplicate is not an eligible new character.
   if(pool.some(slot=>slot.appearance===appearance&&slot.assigned!==null))return "pending";
   try{createSlot(appearance);return "ready";}
   catch(error){
     failed.add(appearance);
     console.warn("[PED-002] GLB lacks valid rig/geometry; NPC remains absent",appearance,error);
     discardAsset(appearance);return "failed";
   }
 };
 const groundSupport=(sim:NorthHeightsPedestrianSimulator001,a:PedAgent001)=>{
   const start=sim.graph.nodes.get(a.route[0]??"");
   const end=sim.graph.nodes.get(a.route[a.route.length-1]??"");
   const door=start?.kind==="entrance"&&Math.hypot(a.x-start.x,a.z-start.z)<=1
     ?start:end?.kind==="entrance"&&Math.hypot(a.x-end.x,a.z-end.z)<=1?end:null;
   return ground(a.x,a.z)+northHeightsPedestrianSurfaceOffset001(a.x,a.z,door);
 };
 report?.("60 unique NPC appearances available for player-centred proximity streaming");
 return{
   get ready(){return !disposed;},
   get active(){return assigned.size;},
   get pooled(){return pool.length;},
   get skeletons(){return createdSkeletons;},
   get loadedAppearances(){return containers.size;},
   get failedAppearances(){return failed.size;},
   get pendingAppearances(){return pending.size;},
   get evictedAppearances(){return evicted;},
   get lastUpdateMs(){return lastUpdateMs;},
   prepareAppearance,
   isPresented:(id)=>assigned.has(id),
   update(sim,playerPosition){
     if(cancelled())return;
     const started=performance.now();
     frame++;
     const now=started;
     if(playerPosition&&Number.isFinite(playerPosition.x)&&Number.isFinite(playerPosition.z)){
       lastValidCentre={x:playerPosition.x,z:playerPosition.z};
       lastValidCentreAt=now;
     }
     // Keep the last actor position briefly through boarding/mode transitions.
     // Never substitute camera position; after the grace window freeze residency.
     const point=lastValidCentre&&now-lastValidCentreAt<=2000?lastValidCentre:null;
     if(!point){
       // No controlled actor position is available: stop active rigs in a bounded
       // way rather than leaving remote-camera/fly-mode skeletons running forever.
       let released=0;
       for(const slot of assigned.values()){
         if(released>=maxReleasesPerFrame)break;
         release(slot);released++;
       }
       lastUpdateMs=performance.now()-started;
       return;
     }
     const supportY=(a:PedAgent001)=>groundSupport(sim,a);
     // Local mode is already spatially bounded to the current block (plus
     // its handoff). No second radial cull can create a nearby invisible body.
     const eligible=(a:PedAgent001,active:boolean)=>blockLocal?a.state!=="inside":
       pedestrianCharacterEligible001(a,point,active,mobile);
     const byId=new Map(sim.agents.map(a=>[a.id,a]));
     let releasedThisFrame=0;
     for(const [id,slot] of [...assigned]){
       const agent=byId.get(id);
       if((!agent||!eligible(agent,true))&&
          (blockLocal||releasedThisFrame<maxReleasesPerFrame)){
         release(slot);releasedThisFrame++;
       }
     }
     const candidates=sim.agents.filter(a=>
       !assigned.has(a.id)&&eligible(a,false));
     candidates.sort((a,b)=>{
       const priority=pedestrianCharacterPriority001(a.state)-pedestrianCharacterPriority001(b.state);
       if(priority)return priority;
       return ((a.x-point.x)**2+(a.z-point.z)**2)-
         ((b.x-point.x)**2+(b.z-point.z)**2);
     });
     let activatedThisFrame=0,createdThisFrame=0;
     for(const a of candidates){
       if(!containers.has(a.appearanceId)){
         requestAsset(a.appearanceId);continue;
       }
       if(activatedThisFrame>=maxActivationsPerFrame)continue;
       let slot=pool.find(p=>p.assigned===null&&p.appearance===a.appearanceId);
       if(!slot){
         if(createdThisFrame>=maxActivationsPerFrame)continue;
         try{slot=createSlot(a.appearanceId);createdThisFrame++;}
         catch(error){
           failed.add(a.appearanceId);
           console.warn("[PED-002] GLB lacks valid rig/geometry; NPC remains absent",a.appearanceId,error);
           discardAsset(a.appearanceId);continue;
         }
       }
       lastUsed.set(a.appearanceId,frame);
       slot.assigned=a.id;assigned.set(a.id,slot);
       slot.anchor.position.set(a.x,supportY(a),a.z);
       slot.anchor.rotation.y=a.heading;
       slot.anchor.setEnabled(true);
       play(slot,pedestrianCharacterClip001(a.state));
       activatedThisFrame++;
     }
     let audible=0;
     for(const [id,slot] of assigned){
       const a=byId.get(id);
       if(!a)continue;
       lastUsed.set(slot.appearance,frame);
       slot.anchor.position.set(a.x,supportY(a),a.z);
       slot.anchor.rotation.y+=angleDelta(slot.anchor.rotation.y,a.reaction?.facing??a.heading)*.25;
       const gait=a.reaction?.pose==="Wave"&&a.reaction.walkingWave?"walkingWave":a.reaction?.pose??(a.reaction?.panic&&a.state!=="wait"?"run":pedestrianCharacterClip001(a.state));
       play(slot,gait);
       if(step&&slot.playing&&(gait==="walk"||gait==="run"||gait==="walkingWave")&&
          (a.x-point.x)**2+(a.z-point.z)**2<12**2&&audible++<4){
         const side=slot.clock.sample(slot.playing,gait==="walkingWave"?"walk":gait);
         if(side!==null)step(a,side,gait==="run",slot.anchor.position.y);
       }else slot.clock.reset();
     }
     if(frame%90===0||(blockLocal&&releasedThisFrame>0))prune();
     lastUpdateMs=performance.now()-started;
   },
   dispose,
 };
}

// Keep the source curves immutable. Only the hip translation needs a copy,
// scaled by the rest heights of these two compatible rigs.
export function bindPedestrianPose(scene:Scene,source:AnimationGroup,walk:AnimationGroup,restHeight:number){
 const targets=new Map(walk.targetedAnimations.map(t=>[t.target.name.replace(/^ped001-\d+-/,""),t.target]));
 const group=new AnimationGroup(source.name,scene);
 for(const {target,animation} of source.targetedAnimations){
   const joint=targets.get(target.name);
   if(!joint)continue;
   if(target.name==="Hips"&&animation.targetProperty==="position"){
     const ratio=restHeight/target.position.y;
     const motion=animation.clone();
     motion.setKeys(animation.getKeys().map(k=>({...k,value:k.value.scale(ratio)})));
     group.addTargetedAnimation(motion,joint);
   }else group.addTargetedAnimation(animation,joint);
 }
 return group;
}
