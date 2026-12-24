/**
 * NH-REBUILD-001 — deterministic, entirely native North Heights visual geometry.
 * The rejected City Pack 8 contributes only design cues (density, skyline variation,
 * and block rhythm). No mesh, material, texture or runtime fetch comes from that GLB.
 * This preview-only procedural grammar is intended for later migration into the
 * canonical CitySpec + BuildingGenerator after owner layout review.
 */
import {
  Color3, DynamicTexture, FresnelParameters, Material, Matrix, Mesh, MeshBuilder, Quaternion, Scene, StandardMaterial, Texture, Vector3, VertexData,
} from "@babylonjs/core";
import type { BuildingArchetype, BuildingSpec } from "@/game/world-generation/schema";
import { MATERIAL_FAMILIES, type MaterialFamilyId } from "@/game/world-generation/representation-materials";
import { createSurfaceTexture } from "@/game/world-generation/surface-textures";
import { createNorthHeightsRoads003 } from "./north-heights-roads-003";
import { attachNorthHeightsGrass004, planNorthHeightsTrees004, type TreeLocation } from "./north-heights-trees-004";
import {finchFloorRing004,finchTerrainHeight006,FINCH_LOBBY_FOOTPRINT_006} from "./north-heights-finch-elevator-structure-004";
import {northHeightsBuildingShaft019} from "./north-heights-building-lift-plan-019";

import {createNorthHeightsBlockSurfaces008} from "./north-heights-block-surfaces-008";
import {planNorthHeightsYardTrees014} from "./north-heights-yard-trees-014";
import {NORTH_HEIGHTS_PARKING_LOTS_010,NORTH_HEIGHTS_RESERVED_PARKING_BLOCKS_010,
 NORTH_HEIGHTS_PORTAL_WIDTH_010,NORTH_HEIGHTS_PORTAL_HEIGHT_010} from "./north-heights-spatial-plan-010";

export interface NorthHeightsGenerated {
  readonly count: number;
  readonly blocks: number;
  readonly instanceCount: number;
  /** Enabled building detail only; excludes roads, landscaping and parking. */
  readonly buildingDetailIndices: number;
  readonly buildingStream: NorthHeightsBuildingStreamP2 | null;
  readonly treeLocations: readonly TreeLocation[];
  readonly streetCount: number;
  readonly lotSpecs: readonly BuildingSpec[];
  readonly parkingLots: typeof NORTH_HEIGHTS_PARKING_LOTS_010;
  readonly focus: Vector3;
  readonly overview: Vector3;
  readonly dimensions: { width: number; height: number };
}

type Family = "glass" | "office" | "loft" | "residential" | "estate" | "civic";
type Lot = { id: string; x: number; z: number; width: number; depth: number;
  floors: number; floorHeight: number; family: Family; accent: number; block: string; };
type BoxSpec = { x: number; y: number; z: number; w: number; h: number; d: number; rot?: number };
const EXTENT = 320;
const ROAD = 8;
const WALK = 3.75;
const CURB = 0.20;
const STEP = 64;
const STREETS = Array.from({length: 11}, (_, i) => -320 + i * 64);
const MIDPOINTS = Array.from({length: 10}, (_, i) => -288 + i * 64);
const palette: Record<string, string> = {
  "stone-a": "#858681", "stone-b": "#a5a597", "stone-c": "#4e595d",
  "office-a": "#697983", "office-b": "#40565f", "office-c": "#7d8e92",
  "brick-a": "#87695b", "brick-b": "#a47d69", "brick-c": "#c4a58b",
  "res-a": "#d1c4b0", "res-b": "#aba28f", "res-c": "#c3b7a9",
  "roof": "#303c43", "roof-light": "#5c6971", "metal": "#74848b", "mullion": "#344a55",
  "glass": "#31566c", "glass-mid": "#537587", "glass-warm": "#445961",
  "glass-lit": "#9a9071", "glass-dark": "#1d3948",
  "road": "#303536", "pavement": "#696964", "curb": "#85837b",
  "lane": "#b9a069", "concrete": "#9fa4a0",
  "grass": "#36573e", "grass-light": "#587858",
  "trunk": "#675346", "leaf-a": "#3c684f", "leaf-b": "#568462", "leaf-c": "#78946a",
  "door": "#243139", "lamp": "#e7ddb8", "interior": "#151b22", "crosswalk": "#deded8",
  "interior-white": "#ffffff",
  // Finch HQ tower glazing (all 53 floors), distinct from the rest of the district.
  "finch-office-clear": "#c7e3ed",
};
const random = (seed: number) => {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const snap = (n: number) => Math.round(n * 1000) / 1000;
const low = (a: number, b: number, c: number) => Math.max(a, Math.min(b, c));
export function northHeightsGround(x: number, z: number) {
  // Lower urban terraces fall toward Meridian Central; northern ridge rises 44m.
  const rise = Math.max(0, (z + 120) / 440);
  return 3.5 + 44 * rise * rise + 0.018 * (x + EXTENT) +
    1.1 * Math.sin(x / 84) + 0.9 * Math.cos(z / 91);
}
function familyAt(ix: number, iz: number, rand: number): Family {
  const x = MIDPOINTS[ix]!, z = MIDPOINTS[iz]!;
  const core = Math.abs(x - 12) / 210 + Math.abs(z + 95) / 270;
  if (z > 145) return rand > 0.25 ? "estate" : "residential";
  if (core < 0.80) return rand < 0.40 ? "glass" : rand < 0.74 ? "office" : "civic";
  if (z < 78 && core < 1.45) return rand < 0.50 ? "loft" : rand < 0.83 ? "office" : "residential";
  return rand < 0.30 ? "loft" : rand < 0.85 ? "residential" : "estate";
}
function floorsFor(family: Family, x: number, z: number, r: number) {
  const landmark = Math.max(0, 1 - (Math.abs(x) + Math.abs(z + 95)) / 310);
  if (family === "glass") return Math.round(15 + r * 19 + landmark * 15);
  if (family === "office") return Math.round(10 + r * 13 + landmark * 7);
  if (family === "civic") return Math.round(7 + r * 9);
  if (family === "loft") return Math.round(4 + r * 7);
  if (family === "residential") return Math.round(4 + r * 7);
  return 2 + Math.floor(r * 3);
}
function planLots(rnd: () => number): Lot[] {
  const planned: Lot[] = [];
  for (let iz = 0; iz < MIDPOINTS.length; iz++) {
    for (let ix = 0; ix < MIDPOINTS.length; ix++) {
      const x = MIDPOINTS[ix]!, z = MIDPOINTS[iz]!;
      const block = "NH-" + String(iz + 1).padStart(2,"0") + "-" + String(ix + 1).padStart(2,"0");
      // Intentionally leave overlooks and parks: blocks are not a uniform wall.
      if ((ix * 5 + iz * 7) % 17 === 0 || (iz === 7 && ix === 4)) continue;
      const family = familyAt(ix, iz, rnd());
      const two = family === "estate" || (family !== "glass" && rnd() < 0.45);
      for (let n = 0; n < (two ? 2 : 1); n++) {
        const row = n === 0 ? -1 : 1;
        const footprint = family === "glass" ? 38 : family === "estate" ? 22 : 35;
        const w = (two ? 20 : footprint) + rnd() * (two ? 4 : 6);
        const d = (two ? 31 : footprint) + rnd() * 6;
        const bx = x + (two ? row * 13.5 : 0) + (rnd() - 0.5) * 3.6;
        const bz = z + (rnd() - 0.5) * 4.5;
        const actualFamily = two && family === "office" && rnd() < 0.3 ? "loft" : family;
        planned.push({
          id: block + "-L" + (n + 1), block, x: snap(bx), z: snap(bz),
          width: snap(w), depth: snap(d),
          floors: floorsFor(actualFamily, bx, bz, rnd()),
          floorHeight: actualFamily === "glass" || actualFamily === "office" ? 3.35 : 3.10,
          family: actualFamily, accent: Math.floor(rnd() * 3),
        });
      }
    }
  }
  // Distinct skyline anchors intentionally occupy three civic/core lots.
  for (const lot of planned) {
    if (lot.block === "NH-04-06") { lot.family = "glass"; lot.floors = 53; }
    if (lot.block === "NH-05-05") { lot.family = "office"; lot.floors = 43; }
    if (lot.block === "NH-03-08") { lot.family = "glass"; lot.floors = 39; }
  }
  return planned;
}
function paint(scene: Scene, name: string, hex: string) {
  const mat = new StandardMaterial("nh-rebuild:" + name, scene);
  mat.diffuseColor = Color3.FromHexString(hex);
  mat.specularColor = name.includes("glass") ? new Color3(0.33,0.37,0.39) : new Color3(0.07,0.08,0.08);
  mat.specularPower = name.includes("glass") ? 85 : 22;
  if (name === "glass-lit" || name === "lamp") mat.emissiveColor = mat.diffuseColor.scale(0.2);
  if (name === "finch-office-clear") {
    // Unlike reflective city glazing, this one office-level sheet shows the
    // real exterior. Depth writes are off so skyline meshes remain visible.
    mat.alpha=.12;
    mat.transparencyMode=Material.MATERIAL_ALPHABLEND;
    mat.disableDepthWrite=true;
    mat.specularColor=new Color3(.04,.06,.07);
    mat.specularPower=22;
  }
  if (name === "glass" || name === "glass-mid" || name === "glass-dark" || name === "glass-warm") {
    mat.alpha = 0.74;
    mat.transparencyMode = Material.MATERIAL_ALPHABLEND;
    mat.disableDepthWrite = true;
  }
  mat.backFaceCulling = false;
  return mat;
}
function terrain(scene: Scene, mat: StandardMaterial) {
  const n = 46, positions: number[] = [], indices: number[] = [], normals: number[] = [], uvs: number[] = [];
  const span = EXTENT * 2 + 25;
  // Extra terrain samples at Finch HQ keep both the visible mesh and Rapier
  // triangles below its flat floor, including along the entire doorway.
  // Do not increase resolution across all 640m of city.
  const axis=(center:number,half:number)=>{
    const coords=Array.from({length:n+1},(_,i)=>-span/2+i*span/n);
    const lo=center-half-2.2,hi=center+half+2.2;
    for(let p=lo;p<=hi;p+=1.05)coords.push(p);
    coords.push(lo,center-half,center+half,hi);
    return [...new Set(coords.map(v=>Number(v.toFixed(5))))].sort((a,b)=>a-b);
  };
  const xAxis=axis(FINCH_LOBBY_FOOTPRINT_006.x,FINCH_LOBBY_FOOTPRINT_006.halfX);
  const zAxis=axis(FINCH_LOBBY_FOOTPRINT_006.z,FINCH_LOBBY_FOOTPRINT_006.halfZ);
  const nx=xAxis.length,nz=zAxis.length;
  for(let row=0;row<nz;row++)for(let col=0;col<nx;col++){
    const x=xAxis[col]!,z=zAxis[row]!;
    positions.push(x,finchTerrainHeight006(x,z,northHeightsGround)-.04,z);
    uvs.push(x/5,z/5);
  }
  for(let row=0;row<nz-1;row++)for(let col=0;col<nx-1;col++){
    const a=row*nx+col,b=a+1,c=a+nx,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  const mesh = new Mesh("nh-ridge-terrain", scene);
  VertexData.ComputeNormals(positions,indices,normals);
  const data = new VertexData();
  data.positions = positions; data.indices = indices; data.normals = normals; data.uvs = uvs;
  data.applyToMesh(mesh);
  mesh.material = mat;
  mesh.isPickable = false;
}
/**
 * Cheap static, skyline/sky reflection panorama. Babylon's SPHERICAL mapping
 * keeps the accepted semi-transparent square apertures, adding sky/sun glints
 * without a costly real-time reflection probe per building.
 */
function createGlassReflection005(scene:Scene):DynamicTexture{
  const tex=new DynamicTexture("nh005-glass-urban-sky-reflection",{
    width:256,height:128,
  },scene,false);
  const ctx=tex.getContext() as CanvasRenderingContext2D;
  const gradient=ctx.createLinearGradient(0,0,0,128);
  gradient.addColorStop(0,"#b8d5e5");
  gradient.addColorStop(.32,"#84a8c3");
  gradient.addColorStop(.53,"#d8dbd0");
  gradient.addColorStop(.56,"#566f80");
  gradient.addColorStop(1,"#2f4855");
  ctx.fillStyle=gradient;ctx.fillRect(0,0,256,128);
  const random=randomReflection005(4598);
  for(let i=0;i<48;i++){
    const x=random()*256,w=2+random()*10,h=6+random()*34;
    ctx.fillStyle=i%3===0?"rgba(27,47,63,.29)":"rgba(48,70,79,.18)";
    ctx.fillRect(x,72-h,w,h);
  }
  ctx.fillStyle="rgba(252,247,225,.45)";
  ctx.fillRect(174,8,3,100);
  ctx.fillRect(180,15,1,88);
  tex.update(false);
  tex.coordinatesMode=Texture.SPHERICAL_MODE;
  tex.level=.24;
  return tex;
}
function randomReflection005(seed:number){
  let v=seed>>>0;return()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296;};
}
type Bucket = { material: StandardMaterial; boxes: BoxSpec[] };
type BuildingMatrices = Map<string,Float32Array>;
const BOX_INDICES=36;
function packBoxMatrices(boxes:readonly BoxSpec[]):Float32Array {
  const arr=new Float32Array(boxes.length*16);
  for(let i=0;i<boxes.length;i++){
    const b=boxes[i]!;
    Matrix.Compose(new Vector3(b.w,b.h,b.d),Quaternion.RotationAxis(Vector3.Up(),b.rot??0),
      new Vector3(b.x,b.y,b.z)).copyToArray(arr,i*16);
  }
  return arr;
}
class InstancedCity {
  private buckets = new Map<string,Bucket>();
  constructor(private readonly scene: Scene, shared?:InstancedCity) {
    // The streamed block is only a geometry recipe. It never creates another
    // palette, texture, reflection or material.
    if(shared){
      for(const [name,bucket] of shared.buckets)this.buckets.set(name,{material:bucket.material,boxes:[]});
      return;
    }
    for (const [name,hex] of Object.entries(palette)) this.buckets.set(name,{material:paint(scene,name,hex),boxes:[]});
    const environment=createGlassReflection005(scene);
    for(const name of ["glass","glass-mid","glass-warm","glass-dark"]){
      const material=this.mat(name);
      material.reflectionTexture=environment;
      material.specularColor=new Color3(.63,.70,.76);
      material.specularPower=125;
      const fresnel=new FresnelParameters();
      fresnel.bias=.08;fresnel.power=2.7;
      fresnel.leftColor=Color3.White();
      fresnel.rightColor=Color3.Black();
      material.reflectionFresnelParameters=fresnel;
    }
    for(const [key,familyId] of [["road","asphalt"],["pavement","sidewalk-paving"]] as const) {
      const family=MATERIAL_FAMILIES[familyId as MaterialFamilyId];
      const mat=this.mat(key);
      mat.diffuseTexture=createSurfaceTexture(scene,{
        key:"nh-rebuild-020:"+key,
        familyId,
        role:"trim",
        // Warm-grey stone aggregate: the pavement stays lighter than asphalt.
        color:key==="pavement"?"#a8a198":family.color,
        roughness:key==="pavement"?.96:family.roughness,
        metalness:family.metalness,
        alpha:family.alpha,
        textureKind:key==="pavement"?"asphalt":family.textureKind,
        textureScale:{u:4,v:4},
        variation:key==="pavement"
          ?{tintBucket:0,weathering:.72,grime:.54,patching:.55,uvOffset:{u:.11,v:.31}}
          :{tintBucket:0,weathering:.64,grime:.58,patching:.48,uvOffset:{u:.17,v:.39}},
      });
      mat.diffuseColor=Color3.White();
      mat.specularColor=new Color3(.025,.025,.025);
      mat.specularPower=8;
    }
  }
  mat(name: string) { return this.buckets.get(name)!.material; }
  box(name: string, x: number,y:number,z:number, w:number,h:number,d:number, rot=0) {
    if (w < 0.005 || h < 0.005 || d < 0.005) return;
    this.buckets.get(name)!.boxes.push({x,y,z,w,h,d,rot});
  }
  get pendingInstances(){return [...this.buckets.values()].reduce((n,b)=>n+b.boxes.length,0);}
  /** Compile one geographic cell without creating any mesh or GPU allocation. */
  takeMatrices():BuildingMatrices{
    const result:BuildingMatrices=new Map();
    for(const [name,entry] of this.buckets){
      if(entry.boxes.length)result.set(name,packBoxMatrices(entry.boxes));
      entry.boxes.length=0;
    }
    return result;
  }
  commit() {
    let instances = 0;
    for (const [name,entry] of this.buckets) {
      if (!entry.boxes.length) continue;
      const template = MeshBuilder.CreateBox("nh-instanced:" + name, {size:1},this.scene);
      template.material = entry.material; template.isPickable = false;
      template.receiveShadows = false;
      template.alwaysSelectAsActiveMesh = true;
      const arr=packBoxMatrices(entry.boxes);
      template.thinInstanceSetBuffer("matrix",arr,16,true);
      template.thinInstanceRefreshBoundingInfo();
      instances += entry.boxes.length;
      entry.boxes.length=0;
    }
    return instances;
  }
}
/**
 * REBUILD-003 square 3.0m module. The original solid exterior box has been
 * removed. Instead these are actual wall piers and spandrel strips bordering
 * square clear openings. A continuous *transparent* glazing plane is placed
 * behind the openings, with a dark inset interior core further behind.
 *
 * One tint per building; no randomly lit white windows. Glass towers use
 * narrow dark mullions; residential/brick uses wider solid spandrels.
 */
function addFacade(city: InstancedCity, lot:Lot, x:number,z:number,base:number,
  height:number,w:number,d:number,mode:Family,accent:number,mobile:boolean,wall:string){
  const isHigh=mode==="glass"||mode==="office";
  // All 53 levels of Finch HQ use the same clear, non-reflective glazing.
  // Keep the approved top-floor split so the highest panes stay flush with
  // the header. Other North Heights buildings keep their existing glass.
  const finchOffice=lot.id==="NH-04-06-L2"&&lot.floors===53;
  const inheritedPane=(isHigh?["glass","glass-mid","glass-dark"]:["glass-warm","glass-dark","glass-mid"])[accent]!;
  const pane=finchOffice?"finch-office-clear":inheritedPane;
  const officeGlassStart=height-lot.floorHeight;
  const regularGlassHeight=finchOffice?officeGlassStart:height;
  const frame=isHigh?"mullion":wall;
  const floors=Math.max(2,lot.floors);
  const sill=isHigh?.38:.62;
  const bayTarget=3.15;
  const facade=(side:"x"|"z",sign:number)=>{
    const length=side==="z"?w:d;
    const bays=Math.max(2,Math.round(length/bayTarget));
    const bay=length/bays;
    // The glazed sheet is an actual transmissive surface; no opaque exterior
    // geometry is generated over or behind individual square apertures.
    const xg=side==="z"?x:x+sign*(w/2+.005);
    const zg=side==="z"?z+sign*(d/2+.005):z;
    // Every facade face uses the same closed glazing grammar; the former +Z entrance is an ordinary window bay.
    const entranceFace=false;
    const openingWidth=Math.min(NORTH_HEIGHTS_PORTAL_WIDTH_010,w*.45);
    if(entranceFace){
      // Preserve the real ground-floor entrance, splitting only the upper
      // Finch level off so it can be genuinely transparent.
      const panelSpan=(length-.5-openingWidth)/2;
      for(const direction of [-1,1])
        city.box(pane,x+direction*(openingWidth/2+panelSpan/2),
          base+regularGlassHeight/2,zg,panelSpan,regularGlassHeight-.24,.055);
      if(regularGlassHeight>NORTH_HEIGHTS_PORTAL_HEIGHT_010+.6)
        city.box(pane,x,base+NORTH_HEIGHTS_PORTAL_HEIGHT_010+
          (regularGlassHeight-.24-NORTH_HEIGHTS_PORTAL_HEIGHT_010)/2,zg,
          openingWidth,regularGlassHeight-.24-NORTH_HEIGHTS_PORTAL_HEIGHT_010,.055);
    }else city.box(pane,xg,base+regularGlassHeight/2,zg,
      side==="z"?length-.5:.055,regularGlassHeight-.24,
      side==="z"?.055:length-.5);
    if(finchOffice){
      // Continuous top sheet: flush with the upper facade perimeter. The
      // horizontal mullion masks its lower seam at the Floor-53 boundary.
      city.box("finch-office-clear",xg,
        base+officeGlassStart+lot.floorHeight/2,zg,
        side==="z"?length-.5:.055,lot.floorHeight,
        side==="z"?.055:length-.5);
    }
    const xf=(at:number)=>side==="z"?x+at:x+sign*(w/2+.06);
    const zf=(at:number)=>side==="z"?z+sign*(d/2+.06):z+at;
    // Vertical piers (true facade solids) terminate at each window edge.
    for(let col=0;col<=bays;col++){
      const at=-length/2+col*bay;
      if(entranceFace&&Math.abs(at)<openingWidth/2+.16){
        if(height>NORTH_HEIGHTS_PORTAL_HEIGHT_010)
          city.box(frame,xf(at),base+NORTH_HEIGHTS_PORTAL_HEIGHT_010+
            (height-NORTH_HEIGHTS_PORTAL_HEIGHT_010)/2,zf(at),
            isHigh?.16:.44,height-NORTH_HEIGHTS_PORTAL_HEIGHT_010,isHigh?.16:.44);
      }else city.box(frame,xf(at),base+height/2,zf(at),
        side==="z"?isHigh?.16:.44:.16,height,side==="z"?.16:isHigh?.16:.44);
    }
    if(entranceFace&&isHigh){
      // Steel jambs and header now connect the lower glazing to the facade.
      for(const direction of [-1,1])
        city.box(frame,xf(direction*openingWidth/2),base+
          NORTH_HEIGHTS_PORTAL_HEIGHT_010/2,zf(0),
          .16,NORTH_HEIGHTS_PORTAL_HEIGHT_010+.16,.20);
      city.box(frame,xf(0),base+NORTH_HEIGHTS_PORTAL_HEIGHT_010,zf(0),
        openingWidth+.16,.16,.20);
    }
    // Continuous physical sills/spandrels with apertures between; horizontal
    // grid level remains 1:1-ish with 3.35/3.10m storey heights.
    // Finch's 53rd-floor top header must never be skipped by mobile stride=2.
    const stride=finchOffice?1:mobile&&floors>20?2:1;
    for(let floor=0;floor<=floors;floor+=stride){
      const y=base+Math.min(floor,floors)*lot.floorHeight+.13;
      if(y>base+height+.2)break;
      if(entranceFace&&floor===0){
        const remaining=(length-openingWidth)/2;
        for(const direction of [-1,1])
          city.box(frame,xf(direction*(openingWidth/2+remaining/2)),y,zf(0),
            remaining,sill,.20);
      }else city.box(frame,xf(0),y,zf(0),
        side==="z"?length:.20,sill,side==="z"?.20:length);
    }
    if(floors%stride!==0)
      city.box(frame,xf(0),base+height-.02,zf(0),side==="z"?length:.20,sill,side==="z"?.20:length);
  };
  facade("z",1);facade("z",-1);facade("x",1);facade("x",-1);
  // All facade bays are closed glazing. No pedestrian portal or visible entrance is generated.
}
function buildBuilding(city:InstancedCity, lot:Lot, mobile:boolean, skyline=false) {
  const x=lot.x,z=lot.z,y=northHeightsGround(x,z),w=lot.width,d=lot.depth;
  const style=lot.family, height=lot.floors*lot.floorHeight;
  const wall=style==="glass" ? ["office-b","office-c","office-a"][lot.accent]! :
    style==="office" ? ["office-a","office-b","office-c"][lot.accent]! :
    style==="loft" ? ["brick-a","brick-b","brick-c"][lot.accent]! :
    style==="residential" ? ["res-a","res-b","res-c"][lot.accent]! :
    style==="estate" ? ["res-c","stone-b","res-a"][lot.accent]! : "stone-b";
  const podium = style==="glass" || style==="office";
  const podiumH = podium ? 6.4 : 0;
  // NH-010: original podium's ~0.9m-high solid plinth made even an open
  // portal impossible to step through. Keep a shallow 0.19m foundation:
  // accessible from normal terrain/sidewalk by the existing Rapier autostep.
  city.box("concrete",x,y+.095,z,w+1.8,.19,d+1.8);
  if(skyline){
    // Distant silhouette only: exact footprint, height and roof crown, with
    // coarse material bands. No invisible floor slabs or lift shaft geometry.
    // A solid backing avoids looking through the entire distant building.
    const base=y+.8;
    city.box(wall,x,base+height/2,z,w,height,d);
    const pane=(podium?["glass","glass-mid","glass-dark"]:["glass-warm","glass-dark","glass-mid"])[lot.accent]!;
    const frame=podium?"mullion":wall;
    for(const side of ["x","z"] as const)for(const sign of [-1,1]){
      const length=side==="z"?w:d;
      const faceX=side==="z"?x:x+sign*(w/2+.035);
      const faceZ=side==="z"?z+sign*(d/2+.035):z;
      city.box(pane,faceX,base+height/2,faceZ,side==="z"?length-.5:.045,
        height-.24,side==="z"?.045:length-.5);
      // At distance a few representative bands preserve the facade's character.
      const stride=Math.max(2,Math.ceil(lot.floors/5));
      for(let f=stride;f<lot.floors;f+=stride){
        city.box(frame,faceX+ (side==="x"?sign*.05:0),base+f*lot.floorHeight,faceZ+(side==="z"?sign*.05:0),
          side==="z"?length:.16,podium?.38:.62,side==="z"?.16:length);
      }
      for(const offset of [-length/4,length/4]){
        city.box(frame,faceX+(side==="z"?offset:sign*.05),base+height/2,faceZ+(side==="x"?offset:sign*.05),
          .16,height,.16);
      }
    }
  }else{
  // Physically empty rooms, no dark central cuboid, no furniture. One shared
  const shaft=northHeightsBuildingShaft019({id:lot.id,position:{x,z},
   overrides:{width:w,depth:d,floors:lot.floors,floorHeight:lot.floorHeight}});
  if(shaft&&!shaft.finch){
   // Shared glass structure stays batched. Only an occupied cabin animates.
   const h=shaft.topFloorOffset-shaft.bottomFloorOffset+lot.floorHeight-.12;
   const cy=y+shaft.bottomFloorOffset+h/2;
   city.box("glass-mid",shaft.x-shaft.halfX,cy,shaft.z,.07,h,shaft.halfZ*2);
   city.box("glass-mid",shaft.x+shaft.halfX,cy,shaft.z,.07,h,shaft.halfZ*2);
   city.box("glass-mid",shaft.x,cy,shaft.z-shaft.halfZ,shaft.halfX*2,h,.07);
  }
  // PURE WHITE slab family for floor surfaces and interior roof undersides.
  city.box("interior-white",x,y+.22,z,w-.6,.10,d-.6);
  for(let f=1;f<lot.floors;f++){
    const fy=y+.80+f*lot.floorHeight;
    if(shaft){
      for(const part of finchFloorRing004(x,z,w-.6,d-.6,shaft))
        city.box("interior-white",part.x,fy,part.z,part.width,.14,part.depth);
    }else city.box("interior-white",x,fy,z,w-.6,.14,d-.6);
  }
  city.box("interior-white",x,y+height+.63,z,w-.6,.14,d-.6);
  // Continuous structural skirting closes the former +Z entrance footprint.
  const skirt=.62,skirtY=y+.18+skirt/2;
  city.box("concrete",x,skirtY,z-d/2,w,skirt,.22);
  city.box("concrete",x-w/2,skirtY,z,.22,skirt,d);
  city.box("concrete",x+w/2,skirtY,z,.22,skirt,d);
  city.box("concrete",x,skirtY,z+d/2,w,skirt,.22);
  if(podium) {
    // Open-sided podium: structural corner piers, not an opaque box hiding glass.
    // AOB-010: the pier top meets the underside of the actual podium slab.
    const slabUnder=y+podiumH+.9-.55/2;
    const pierBase=y+.18;
    const pierHeight=slabUnder-pierBase+.035;
    const pierY=pierBase+pierHeight/2;
    for(const sx of [-1,1])for(const sz of [-1,1])
      city.box("stone-c",x+sx*(w/2+.7),pierY,z+sz*(d/2+.7),1.1,pierHeight,1.1);
    if(shaft?.finch){
      // Finch HQ already has a structural Floor 3 ring: its slab top is
      // y + .8 + 2*3.1 + .07 = y + 7.07m.
      // The legacy podium cap, centred at y + 7.3m with .55m thickness,
      // reached y + 7.575m, obscuring tiles and clipping character feet.
      // Omit this visual-only overlap; preserve the real floor and shaft.
    }else if(shaft){
      for(const part of finchFloorRing004(x,z,w+2.4,d+2.4,shaft))
        city.box("stone-c",part.x,y+podiumH+.9,part.z,part.width,.55,part.depth);
    }else city.box("stone-c",x,y+podiumH+.9,z,w+2.4,.55,d+2.4);
    // AOB-008: remove the isolated podium panes offset 1.27m from the facade.
    // The shared facade-glass plane is now the single source of truth.
  }
  addFacade(city,lot,x,z,y+.8,height,w,d,style,lot.accent,mobile,wall);
  }
  // Distinct roof silhouettes: parapets, crowns, elevator headhouses and
  // rooftop mechanics; not a flat repeated UV texture across whole skyline.
  const top = y+height+.8;
  city.box("roof",x,top+.25,z,w+.25,.5,d+.25);
  city.box("roof-light",x,top+.75,z,w+.6,.8,.40);
  city.box("roof-light",x,top+.75,z-d/2,w+.6,.8,.40);
  city.box("roof-light",x-w/2,top+.75,z,.40,.8,d);
  city.box("roof-light",x+w/2,top+.75,z,.40,.8,d);
  const roofLevel = top+1;
  if(style==="glass" || style==="office") {
    const cw=Math.min(12,w*.5),cd=Math.min(10,d*.4);
    city.box("metal",x-2,roofLevel+2.3,z-1,cw,4.6,cd);
    city.box("roof",x-2,roofLevel+4.8,z-1,cw+.55,.45,cd+.55);
    if(lot.floors>35) {
      city.box("metal",x,roofLevel+7.5,z,.32,11,.32);
      city.box("lamp",x,roofLevel+13,z,.6,.35,.6);
    }
  } else {
    city.box("roof-light",x+2,roofLevel+.9,z-2,Math.min(5,w*.22),1.8,Math.min(7,d*.24));
  }
  if(style==="estate"&&!skyline) {
    city.box("grass-light",x,y+.40,z+d*.67,w*.78,.30,5);
    city.box("metal",x, y+2.2,z+d/2+3.1,w*.55,1.7,.13);
  }
  return height;
}
/** P2 only. The deterministic lot plan remains global for map/physics, but
 * full-detail matrices exist only for the near and warm cells. One material
 * batch per representation (not one draw-call family per block) prevents
 * fragmentation from undoing the benefit of geographic residency.
 */
type BlockPoint={x:number;z:number};
type BlockCell={ix:number;iz:number};
export type BuildingStreamStatsP2={
  detailIndices:number;skylineIndices:number;detailBlocks:number;
  preparedBlocks:number;residentBlocks:number;builds:number;releases:number;
};
const GRID_SIZE=MIDPOINTS.length;
const BLOCK_HYSTERESIS=3;
const blockKey=(ix:number,iz:number)=>iz*GRID_SIZE+ix;
function cellAt(p:BlockPoint,prior:BlockCell|null):BlockCell{
  const index=(v:number)=>Math.max(0,Math.min(GRID_SIZE-1,Math.floor((v+EXTENT)/STEP)));
  if(prior&&p.x>=-EXTENT+prior.ix*STEP-BLOCK_HYSTERESIS&&p.x<=-EXTENT+(prior.ix+1)*STEP+BLOCK_HYSTERESIS&&
    p.z>=-EXTENT+prior.iz*STEP-BLOCK_HYSTERESIS&&p.z<=-EXTENT+(prior.iz+1)*STEP+BLOCK_HYSTERESIS)return prior;
  return {ix:index(p.x),iz:index(p.z)};
}
function blockRing(center:BlockCell,radius:number):number[]{
  const keys:number[]=[];
  for(let iz=Math.max(0,center.iz-radius);iz<=Math.min(GRID_SIZE-1,center.iz+radius);iz++)
    for(let ix=Math.max(0,center.ix-radius);ix<=Math.min(GRID_SIZE-1,center.ix+radius);ix++)keys.push(blockKey(ix,iz));
  return keys;
}
function combineMatrices(blocks:readonly BuildingMatrices[]):BuildingMatrices{
  const lengths=new Map<string,number>();
  for(const bucket of blocks)for(const [name,matrices] of bucket)lengths.set(name,(lengths.get(name)??0)+matrices.length);
  const result:BuildingMatrices=new Map();
  // Retain original palette order for deterministic material submission.
  for(const name of Object.keys(palette))if(lengths.has(name))result.set(name,new Float32Array(lengths.get(name)!));
  const offsets=new Map<string,number>();
  for(const bucket of blocks)for(const [name,matrices] of bucket){
    const offset=offsets.get(name)??0;
    result.get(name)!.set(matrices,offset);offsets.set(name,offset+matrices.length);
  }
  return result;
}
class BuildingBatchesP2{
  private meshes=new Map<string,Mesh>();
  constructor(private scene:Scene,private materials:InstancedCity,private prefix:string){}
  replace(buckets:BuildingMatrices):number{
    for(const [name,mesh] of this.meshes)if(!buckets.has(name)){
      mesh.dispose(false,false);this.meshes.delete(name);
    }
    let indices=0;
    for(const [name,matrices] of buckets){
      let mesh=this.meshes.get(name);
      if(!mesh){
        mesh=MeshBuilder.CreateBox(this.prefix+name,{size:1},this.scene);
        mesh.material=this.materials.mat(name);mesh.isPickable=false;mesh.receiveShadows=false;
        // Unlike the legacy district-wide batches, these have bounded detail
        // and real refreshed bounds, so standard frustum culling remains legal.
        mesh.alwaysSelectAsActiveMesh=false;
        this.meshes.set(name,mesh);
      }
      mesh.thinInstanceSetBuffer("matrix",matrices,16,true);
      mesh.thinInstanceRefreshBoundingInfo();
      indices+=mesh.getTotalIndices()*mesh.thinInstanceCount;
    }
    return indices;
  }
  dispose(){for(const mesh of this.meshes.values())mesh.dispose(false,false);this.meshes.clear();}
}
export class NorthHeightsBuildingStreamP2{
  private readonly lotsByCell=new Map<number,Lot[]>();
  private readonly skyline=new Map<number,BuildingMatrices>();
  private readonly resident=new Map<number,BuildingMatrices>();
  private readonly detailBatches:BuildingBatchesP2;
  private readonly skylineBatches:BuildingBatchesP2;
  private center:BlockCell|null=null;
  private near:number[]=[];
  private warm:number[]=[];
  private detailIndices=0;
  private skylineIndices=0;
  private builds=0;
  private releases=0;
  private disposed=false;
  constructor(private readonly scene:Scene,private readonly materials:InstancedCity,
    lots:readonly Lot[],private readonly mobile:boolean,spawn:BlockPoint){
    this.detailBatches=new BuildingBatchesP2(scene,materials,"nh-p2:detail:");
    this.skylineBatches=new BuildingBatchesP2(scene,materials,"nh-p2:skyline:");
    for(const lot of lots){
      const cell=cellAt(lot,null),key=blockKey(cell.ix,cell.iz);
      const group=this.lotsByCell.get(key)??[];
      group.push(lot);this.lotsByCell.set(key,group);
    }
    // Only a cheap silhouette recipe is prepared for the whole map.
    for(const key of this.lotsByCell.keys())this.skyline.set(key,this.compile(key,true));
    this.update(spawn,false);
  }
  private compile(key:number,skyline:boolean){
    const recipe=new InstancedCity(this.scene,this.materials);
    for(const lot of this.lotsByCell.get(key)??[])buildBuilding(recipe,lot,this.mobile,skyline);
    return recipe.takeMatrices();
  }
  private prepare(key:number){
    if(!this.resident.has(key)){this.resident.set(key,this.compile(key,false));this.builds++;}
  }
  update(point:BlockPoint,prepareWarm=true):void{
    if(this.disposed||!Number.isFinite(point.x)||!Number.isFinite(point.z))return;
    const center=cellAt(point,this.center);
    if(center.ix!==this.center?.ix||center.iz!==this.center?.iz){
      this.center=center;
      this.near=blockRing(center,1);
      const nearSet=new Set(this.near);
      const retained=blockRing(center,2),retainSet=new Set(retained);
      this.warm=retained.filter(key=>!nearSet.has(key));
      // Release CPU preparation outside the 5x5 window. Replacement of the
      // two GPU buffer families below releases the prior active instance data.
      for(const key of this.resident.keys())if(!retainSet.has(key)){
        this.resident.delete(key);this.releases++;
      }
      // Normally these cells have been prepared before crossing a boundary.
      // A reset / explicit camera teleport still produces a complete near
      // scene before the next draw; never reveal an empty cell.
      for(const key of this.near)this.prepare(key);
      const visibleDetail=this.near.map(key=>this.resident.get(key)!);
      const distant=[...this.skyline.entries()].filter(([key])=>!nearSet.has(key)).map(([,v])=>v);
      this.detailIndices=this.detailBatches.replace(combineMatrices(visibleDetail));
      this.skylineIndices=this.skylineBatches.replace(combineMatrices(distant));
    }
    if(prepareWarm&&this.resident.size<this.near.length+this.warm.length){
      // At most one quiet CPU-only recipe per rendered frame. The nearest
      // approaching block comes first; no eager upload of the warm ring.
      let next:number|undefined,best=Infinity;
      for(const key of this.warm){
        if(this.resident.has(key))continue;
        const x=MIDPOINTS[key%GRID_SIZE]!,z=MIDPOINTS[Math.floor(key/GRID_SIZE)]!;
        const distance=(x-point.x)**2+(z-point.z)**2;
        if(distance<best){next=key;best=distance;}
      }
      if(next!==undefined)this.prepare(next);
    }
  }
  get stats():BuildingStreamStatsP2{
    return {detailIndices:this.detailIndices,skylineIndices:this.skylineIndices,
      detailBlocks:this.near.length,preparedBlocks:this.resident.size-this.near.length,
      residentBlocks:this.resident.size,builds:this.builds,releases:this.releases};
  }
  dispose(){
    if(this.disposed)return;
    this.disposed=true;this.detailBatches.dispose();this.skylineBatches.dispose();
    this.resident.clear();this.skyline.clear();this.lotsByCell.clear();
    this.near=[];this.warm=[];this.detailIndices=0;this.skylineIndices=0;
  }
}
/** South Ward's two-lane centre dash: one mark per road span, never over junctions. */
function addTwoLaneMarkings005(city:InstancedCity){
  let count=0;
  for(const axis of ["x","z"] as const)for(const fixed of STREETS){
    for(let s=0;s<STREETS.length-1;s++){
      const from=STREETS[s]!+7,to=STREETS[s+1]!-7;
      for(let at=from+3;at+3<to;at+=9){
        if(axis==="z"){
          city.box("lane",fixed,northHeightsGround(fixed,at)+.108,at,.13,.013,3.4);
        } else {
          city.box("lane",at,northHeightsGround(at,fixed)+.108,fixed,3.4,.013,.13);
        }
        count++;
      }
    }
  }
  return count;
}
// NH-LAMP-012: generated box streetlights retired. Owner GLBs are streamed
// and thin-instanced after the first playable frame, outside scene build.
export function buildNorthHeightsReconstruction(scene:Scene, mobile:boolean,
  streamSpawn?:BlockPoint):NorthHeightsGenerated {
  const city=new InstancedCity(scene);
  attachNorthHeightsGrass004(scene,city.mat("grass"));
  terrain(scene,city.mat("grass"));
  // Sidewalk top and fascia now share one lit concrete material and upward
  // shading normals (NH003). No independent unlit curb tint is permitted.
  const roads=createNorthHeightsRoads003(scene,STREETS,northHeightsGround,{
    asphalt:city.mat("road"),pavement:city.mat("pavement"),
    curb:city.mat("curb"),crossing:city.mat("crosswalk"),marking:city.mat("lane"),
  });
  console.info("[NH-REBUILD-003] South Ward road batch",roads);
  const rnd=random(503021);
  const lots=planLots(rnd);
  const lotSpecs: BuildingSpec[]=[];
  let tall=0;
  for (const lot of lots) {
    const height=streamSpawn?lot.floors*lot.floorHeight:buildBuilding(city,lot,mobile);
    tall=Math.max(tall,height+northHeightsGround(lot.x,lot.z));
    const archetype: BuildingArchetype =
      lot.family==="glass" ? "podium-tower" :
      lot.family==="office" || lot.family==="civic" ? "office" :
      lot.family==="loft" ? "mixed-use" : "residential";
    lotSpecs.push({
      id:lot.id, seed:lot.id, archetype, yawRadians:0,
      position:{x:lot.x,y:northHeightsGround(lot.x,lot.z),z:lot.z},
      overrides:{width:lot.width,depth:lot.depth,
        floors:lot.floors,floorHeight:lot.floorHeight,
        lodProfile:lot.family==="glass"?"skyline":"standard"},
    });
  }
  const baselineDetailIndices=city.pendingInstances*BOX_INDICES;
  // NH-010: reserved land was not built on by the deterministic seeded
  // generator; marking it occupied converts only this vacant lawn to pavement.
  const occupied=new Set([...lots.map(l=>l.block),...NORTH_HEIGHTS_RESERVED_PARKING_BLOCKS_010]);
  // NH-009: reserve the compact curbside forecourt beside Meridian Boulevard
  // for the genuine six-car fleet. No road, window or main glass material edits.
  const establishedTrees=planNorthHeightsTrees004(MIDPOINTS,occupied,northHeightsGround,mobile)
    .filter(tree=>!NORTH_HEIGHTS_PARKING_LOTS_010.some(lot=>
      Math.abs(tree.x-lot.x)<=lot.width/2+1.5&&
      Math.abs(tree.z-lot.z)<=lot.depth/2+1.5));
  // NH-YARD-014: supplement existing park/road trees with smaller clusters in
  // the new grass setbacks. The candidate planner respects building footprints,
  // open door approaches, original trees, both parking pads and all 359 lamps.
  const addedYardTrees=planNorthHeightsYardTrees014(
    lotSpecs,establishedTrees,northHeightsGround,mobile);
  const parkPlan=[...establishedTrees,...addedYardTrees];
  // NH-YARD-013: keep the two actual parking pads paved, but landscape all
  // occupied building blocks with the EXACT same grass batch/material as parks.
  // Do not pass the broader `occupied` set here: that set is for deciding
  // where trees/buildings may spawn, not for choosing land-surface material.
  // Block caps end at 7.85m from each road axis, leaving the 7.75m sidewalks
  // and existing concrete curbs unaltered. Shared grass geometry remains batched.
  createNorthHeightsBlockSurfaces008(scene,{
    middle:MIDPOINTS,occupied:NORTH_HEIGHTS_RESERVED_PARKING_BLOCKS_010,
    ground:northHeightsGround,trees:parkPlan,
    grass:city.mat("grass"),concrete:city.mat("concrete"),
    excludedGrass:lotSpecs.filter(l=>l.id==="NH-04-06-L2").map(l=>({
      minX:l.position.x-(l.overrides?.width??0)/2-.3,
      maxX:l.position.x+(l.overrides?.width??0)/2+.3,
      minZ:l.position.z-(l.overrides?.depth??0)/2-.3,
      maxZ:l.position.z+(l.overrides?.depth??0)/2+1.5,
    })),
  });
  // Economical shared lines denote six park bays, with a broad empty drive
  // aisle. Preserve the building-free planned block and original road grid.
  for(const lot of NORTH_HEIGHTS_PARKING_LOTS_010){
    for(const stall of lot.stalls){
      const elevation=northHeightsGround(stall.x,stall.z)+.085;
      city.box("crosswalk",stall.x-4,elevation,stall.z, .12,.015,7.0);
      city.box("crosswalk",stall.x+4,elevation,stall.z, .12,.015,7.0);
      city.box("crosswalk",stall.x,elevation,stall.z-3.55, 8,.015,.12);
    }
  }
  const laneDashes=roads.markings;
  const lamps=0; // Live owner-sourced GLBs attach after the first playable frame.
  const staticInstances=city.commit();
  const buildingStream=streamSpawn?new NorthHeightsBuildingStreamP2(scene,city,lots,mobile,streamSpawn):null;
  const buildingDetailIndices=buildingStream?.stats.detailIndices??baselineDetailIndices;
  const instances=staticInstances+(buildingStream?(buildingDetailIndices+buildingStream.stats.skylineIndices)/BOX_INDICES:0);
  const treeLocations=parkPlan;
  const trees=treeLocations.length;
  console.info("[NH-REBUILD-004] owner tree positions planned",{
    trees,existing:establishedTrees.length,yardAndParkAdditions:addedYardTrees.length,
    asset:"tree_low_poly_lowpoly.glb",generatedCanopyCards:0,
  });
  console.info("[NH-REBUILD-001] procedural world",{
    buildings:lots.length,trees,lamps,laneDashes,instances,modelsFromRejectedPack:0,
    mobile,layout:"10x10 city blocks with terrain ridge; deterministic NH-001",
  });
  return {
    count:lots.length,blocks:100,streetCount:STREETS.length*2,instanceCount:instances,
    buildingDetailIndices,buildingStream,
    treeLocations,
    lotSpecs,parkingLots:NORTH_HEIGHTS_PARKING_LOTS_010,dimensions:{width:EXTENT*2,height:tall},
    focus:new Vector3(-30,northHeightsGround(-30,-35)+1.5,-35),
    overview:new Vector3(142,103,-251),
  };
}
