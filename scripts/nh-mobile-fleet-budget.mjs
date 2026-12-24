import {buildTrafficShell} from "./nh-traffic-shell.mjs";
/** PERF-004: build-only, source-derived mobile traffic geometry.
 * Source files, scene hierarchy, material names and authored wheel transforms stay intact.
 * No runtime decimation or source mutation. Transparent glass avoids refraction RTT
 * on this explicitly selected mobile budget preview. */
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {createHash} from "node:crypto";
import {NodeIO,getBounds} from "@gltf-transform/core";
import {ALL_EXTENSIONS} from "@gltf-transform/extensions";
import {simplifyPrimitive,weldPrimitive,draco} from "@gltf-transform/functions";
import {MeshoptSimplifier} from "meshoptimizer";
import draco3d from "draco3dgltf";

const models=[
 ["cybertruck","AOB_Cybertruck.glb"],["temerario","AOB_Lamborghini_Temerario.glb"],
 ["revuelto","AOB_Lamborghini_Revuelto.glb"],["defender","AOB_Land_Rover.glb"],
 ["bmw","AOB_BMW_M4_Competition.glb"],["rover","AOB_Range_Rover_Sport_2018.glb"],
 ["hilux","AOB_Toyota_Hilux.glb"],["dodge","AOB_Dodge_HP.glb"],
];
const out="public/GLBs/PerformanceFleet";
await mkdir(out,{recursive:true});
await MeshoptSimplifier.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({
 "draco3d.decoder":await draco3d.createDecoderModule(),
 "draco3d.encoder":await draco3d.createEncoderModule(),
});
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const count=doc=>doc.getRoot().listNodes().reduce((n,node)=>n+(node.getMesh()?.listPrimitives().reduce((num,p)=>num+(p.getIndices()?.getCount()??p.getAttribute("POSITION").getCount())/3,0)??0),0);
const describe=doc=>doc.getRoot().listNodes().map(n=>({name:n.getName(),translation:n.getTranslation(),rotation:n.getRotation(),scale:n.getScale(),mesh:n.getMesh()?.getName()??null,children:n.listChildren().map(c=>c.getName())}));
const materialNames=doc=>doc.getRoot().listMaterials().map(m=>m.getName());
const primitiveCount=doc=>doc.getRoot().listMeshes().reduce((n,m)=>n+m.listPrimitives().length,0);
const bounds=doc=>getBounds(doc.getRoot().listScenes()[0]);
const rows=[];
for(const [id,file] of models){
 const bytes=await readFile("public/GLBs/Cars/"+file);
 const doc=await io.readBinary(bytes),root=doc.getRoot();
 const before=count(doc),nodes=JSON.stringify(describe(doc)),materials=JSON.stringify(materialNames(doc)),primitives=primitiveCount(doc),originalBounds=bounds(doc);
 let simplified=0,glass=0;
 for(const mesh of root.listMeshes())for(const p of mesh.listPrimitives()){
  // Keep small authored details and glass geometry; simplify each larger
  // rigid primitive independently, preserving material boundaries and UV seams.
  const indices=p.getIndices()?.getCount()??p.getAttribute("POSITION")?.getCount()??0;
  const mat=p.getMaterial();
  if(p.getMode()!==4||indices<768||p.listTargets().length||mat?.getAlphaMode()!=="OPAQUE"||mat?.getExtension("KHR_materials_transmission"))continue;
  weldPrimitive(p,{overwrite:false});
  simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:before>150000?.20:.50,error:.015,lockBorder:false});
  if(p.getIndices().getCount()===0)throw Error("Empty source primitive: "+id+" "+mesh.getName());
  simplified++;
 }
 // Six transmissive glass/lens materials trigger Babylon's scene-wide
 // 1024px half-float, 4x-MSAA opaque render target. Use tinted blended
 // glass instead on the mobile variant; leave base RGB, texture and names.
 for(const m of root.listMaterials()){
  const tr=m.getExtension("KHR_materials_transmission");
  if(!tr||tr.getTransmissionFactor()<=0)continue;
  if(tr.getTransmissionTexture())throw Error("Unreviewed transmission texture: "+id+"/"+m.getName());
  const color=m.getBaseColorFactor();
  const name=m.getName();
  const alpha=m.getAlphaMode()==="BLEND"&&color[3]<1?Math.max(.12,color[3]):
    /dark/i.test(name)?.48:/red|frontlight/i.test(name)?.40:/side/i.test(name)?.30:.20;
  m.setBaseColorFactor([color[0],color[1],color[2],alpha]).setAlphaMode("BLEND");
  m.setExtension("KHR_materials_transmission",null);glass++;
 }
 for(const ext of root.listExtensionsUsed())if(ext.extensionName==="KHR_materials_transmission")ext.dispose();
 const after=count(doc);
 if(!after||after>before||JSON.stringify(describe(doc))!==nodes||JSON.stringify(materialNames(doc))!==materials||primitiveCount(doc)!==primitives)
  throw Error("Source hierarchy/material contract failed: "+id);
 // Preserve approved road fit; check world-space envelope after simplifying.
 const nextBounds=bounds(doc);
 for(let a=0;a<3;a++){
  const size=originalBounds.max[a]-originalBounds.min[a];
  if(Math.abs(nextBounds.min[a]-originalBounds.min[a])>size*.025||Math.abs(nextBounds.max[a]-originalBounds.max[a])>size*.025)
    throw Error("Mobile source envelope exceeded 2.5%: "+id+" axis "+a);
 }
 await doc.transform(draco({method:"edgebreaker",encodeSpeed:8,decodeSpeed:8,quantizePosition:16,quantizeNormal:12,quantizeTexcoord:14}));
 const output=await io.writeBinary(doc);
 const verified=await io.readBinary(output);
 const roundCount=count(verified),roundBounds=bounds(verified);
 // Draco's weld can remove degenerate faces; reject substantive loss.
 if(roundCount>after||roundCount<after*.995||JSON.stringify(describe(verified))!==nodes||JSON.stringify(materialNames(verified))!==materials||primitiveCount(verified)!==primitives)
  throw Error("Round-trip source contract failed: "+id+" "+roundCount+"/"+after);
 for(let a=0;a<3;a++){
  const size=originalBounds.max[a]-originalBounds.min[a];
  if(Math.abs(roundBounds.min[a]-originalBounds.min[a])>size*.025||Math.abs(roundBounds.max[a]-originalBounds.max[a])>size*.025)
    throw Error("Round-trip mobile envelope exceeded 2.5%: "+id+" axis "+a);
 }
 if(verified.getRoot().listExtensionsUsed().some(x=>x.extensionName==="KHR_materials_transmission"))
  throw Error("Mobile refraction pass still enabled: "+id);
 await writeFile(out+"/"+id+".glb",output);
 const shell=await buildTrafficShell(verified,id,out);
 const row={id,shell,source:file,sourceHash:sha(bytes),outputHash:sha(output),sourceTriangles:before,triangles:roundCount,sourceBytes:bytes.length,bytes:output.length,simplifiedPrimitives:simplified,glass};
 rows.push(row);console.log("[NH-MOBILE-FLEET]",JSON.stringify(row));
}
if(rows.reduce((n,r)=>n+r.triangles,0)>=rows.reduce((n,r)=>n+r.sourceTriangles,0)*.5)
 throw Error("Mobile fleet exceeds half of original triangle budget");
await writeFile(out+"/manifest.json",JSON.stringify({schema:"nh-mobile-fleet-v1",models:rows},null,2)+"\n");
