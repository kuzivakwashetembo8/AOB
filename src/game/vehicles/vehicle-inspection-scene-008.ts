/** Isolated inspection of the same eight GLBs used by ambient traffic. */
import {ArcRotateCamera,Color3,Color4,Engine,HemisphericLight,MeshBuilder,
 Scene,StandardMaterial,TransformNode,Vector3} from "@babylonjs/core";
import type {AssetContainer} from "@babylonjs/core";
import {loadFleetGlb,instantiateFleetVehicle,disposeFleetSource,type CybertruckView} from "./cybertruck-glb";
import {configureLocalGameDecoders} from "@/game/core/local-decoders";
import type {GalleryVehicle008} from "./vehicle-inspection-registry-008";
type Perspective008="front"|"rear"|"left"|"right"|"top"|"threeQuarter";
export interface VehicleInspectionScene008 {
 show(model:GalleryVehicle008):Promise<string>;
 view(perspective:Perspective008):void;
 dispose():void;
}
export function createVehicleInspectionScene008(canvas:HTMLCanvasElement):VehicleInspectionScene008{
 configureLocalGameDecoders();
 const engine=new Engine(canvas,true,{stencil:false,preserveDrawingBuffer:false},true);
 engine.setHardwareScalingLevel(Math.max(1,(typeof window==="undefined"?1:window.devicePixelRatio)/1.6));
 const scene=new Scene(engine);
 scene.clearColor=new Color4(.055,.075,.105,1);
 const camera=new ArcRotateCamera("gallery-orbit",-Math.PI/4,Math.PI*.40,9.0,new Vector3(0,1,0),scene);
 camera.lowerBetaLimit=.13;camera.upperBetaLimit=Math.PI*.71;
 camera.lowerRadiusLimit=3.4;camera.upperRadiusLimit=16;camera.wheelPrecision=35;
 camera.panningSensibility=0;camera.attachControl(canvas,true);
 const ambient=new HemisphericLight("gallery-studio-light",new Vector3(.3,1,.2),scene);
 ambient.intensity=1.45;
 const floor=MeshBuilder.CreateGround("gallery-floor",{width:35,height:35},scene);
 const floorMat=new StandardMaterial("gallery-floor-mat",scene);
 floorMat.diffuseColor=Color3.FromHexString("#26303A");
 floorMat.specularColor=Color3.FromHexString("#242E33");
 floor.material=floorMat;floor.position.y=-.025;floor.isPickable=false;
 const resize=()=>engine.resize();
 window.addEventListener("resize",resize);
 engine.runRenderLoop(()=>{if(!scene.isDisposed)scene.render();});
 let closed=false,version=0;
 let current:TransformNode|null=null,source:AssetContainer|null=null,fleetView:CybertruckView|null=null;
 const teardown=()=>{
   fleetView?.dispose();fleetView=null;
   if(source)disposeFleetSource(source);source=null;
   current?.dispose(false,false);current=null;
 };
 function view(perspective:Perspective008){
   const angles:Record<Perspective008,[number,number]>={
     front:[Math.PI/2,Math.PI*.46],rear:[-Math.PI/2,Math.PI*.46],
     left:[0,Math.PI*.48],right:[Math.PI,Math.PI*.48],
     top:[Math.PI/2,.19],threeQuarter:[Math.PI/4,Math.PI*.39]
   };
   const [alpha,beta]=angles[perspective];camera.alpha=alpha;camera.beta=beta;
   camera.radius=9;camera.setTarget(new Vector3(0,1,0));
 }
 return {
  async show(model){
   const currentVersion=++version;teardown();
   if(closed)throw Error("Vehicle gallery disposed");
   const root=new TransformNode("gallery-review:"+model.id,scene);
   current=root;view("threeQuarter");
   try{
    const loaded=await loadFleetGlb(scene,model);
    if(closed||currentVersion!==version){disposeFleetSource(loaded);return "REVIEW SWITCHED";}
    source=loaded;fleetView=instantiateFleetVehicle(scene,loaded,"gallery:"+model.id,model,model.paint);
    fleetView.anchor.parent=root;
    return "SOURCE GLB // "+model.triangles.toLocaleString()+" triangles // "+Math.round(model.bytes/1024)+" KB // "+(model.sourceWheelNodes.length?"4 mapped source wheel assemblies":"TEMPORARY STATIC WHEELS");
   }catch(error){if(!closed&&currentVersion===version)teardown();throw error;}
  },
  view,
  dispose(){
   closed=true;version++;window.removeEventListener("resize",resize);
   engine.stopRenderLoop();teardown();scene.dispose();engine.dispose();
  }
 };
}
