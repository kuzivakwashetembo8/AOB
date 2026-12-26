import {loadSquad} from "./ual-squad";
import {quota,type InvasionStatus} from "./ual-invasion";
import {weatherBlend} from "../audio/weather-audio";
import {districtMix} from "../audio/heights-ambience";
import {StreetReactions,streetTarget,grounded as fallen} from "./pedestrian-reactions";
import {CompanionTrail} from "../character/companion-trail";
import {FootstepClock} from "../audio/character/footstep-clock";
import type {Vec3} from "../physics/rapier-world";
import {NORTH_HEIGHTS_PARKING_LOTS_010} from "./north-heights-spatial-plan-010";
import {CharacterAudioState,northHeightsFootSurface} from "@/game/audio/character/character-audio-001";
import {createWorldHorizon} from "../renderer/world-horizon";
import {buildingRadius} from "../renderer/building-range";
import {resourceHistory} from "../performance/resource-history";
import {northHeightsTrafficFeatures} from "./north-heights-ambient-traffic";
/**
 * GTD-NH-REBUILD-001 — isolated, non-production, procedural North Heights.
 * Rejected City Pack 8 remains a reference image only; ZERO runtime model imports.
 * No generated South Ward, Rapier colliders, traffic, or game-session runtime.
 */
import {
  Color3, Color4, DirectionalLight, Engine, FreeCamera, FxaaPostProcess,
  HemisphericLight, Scene, SceneInstrumentation, Vector3,
} from "@babylonjs/core";
import "@babylonjs/loaders/glTF";
import { configureLocalGameDecoders } from "@/game/core/local-decoders";
import { buildNorthHeightsReconstruction, northHeightsGround, type NorthHeightsGenerated } from "./north-heights-reconstruction-001";
import { placeNorthHeightsTrees004 } from "./north-heights-trees-004";
import {loadNorthHeightsStreetLamps012,planNorthHeightsStreetLamps012,type NorthHeightsLampRenderer012} from "./north-heights-street-lamps-012";
import { createNorthHeightsSky, type NorthHeightsTime } from "./north-heights-sky-002";
import { createNorthHeightsClouds011 } from "./north-heights-clouds-011";
import {createNorthHeightsPrecipitation022} from "@/game/atmosphere/nh022-precipitation";
import {
 NorthHeightsAtmosphereModel022,type AtmosphereSnapshot022,type AtmosphereStatus022,
} from "@/game/atmosphere/nh022-atmosphere-model";
import type {
 CloudChoice022,WeatherCondition022,WeatherMode022,
} from "@/game/atmosphere/nh022-cloud-presets";
import { createReesePlayer001 } from "@/game/character/reese-player-001";
import {loadMeridiaCharacterTrial,type LoadedMeridiaCharacter} from "@/game/character/voight-humanoid-trial";
import type {GameAction} from "@/game/core/types";
import {northHeightsActionControl007,northHeightsUnavailableAction007} from "./north-heights-controls-007";
import { createNorthHeightsWalk005,northHeightsBuildingCollision005, type NorthHeightsWalk005 } from "./north-heights-physics-005";
import {resolveNorthHeightsThirdPersonCamera,northHeightsSkyLookTarget,clampNorthHeightsPitch,clampNorthHeightsActorXZ,type CameraBox} from "@/game/camera/third-person-camera-constraints";
import {northHeightsPointerPitchDelta} from "@/game/input/north-heights-pointer-look";
import {northHeightsLocationAt} from "@/game/world-generation/north-heights-location-009";
import {
  nearestBoardableVehicle,sedanExitCandidates,overlapsAnotherTrafficSedan,
  insideBuildingFootprint,trafficSedanCanExit,trafficHeadingDelta,
} from "@/game/vehicles/nh-opt2-sedan-riding";
import {sampleTrafficVehicleRoadPose013} from "@/game/vehicles/nh013-road-grade-contact";
import {sourceWheelFit007,sedanNativeContactHull007} from "@/game/vehicles/native-seven-vehicle-007";
import type {NH012Agent} from "@/game/traffic/nh012-traffic-simulator";
import {createNorthHeightsSolidField017}
  from "@/game/vehicles/nh-solid-vehicle-collision-017";
import {NH012TrafficSimulator} from "@/game/traffic/nh012-traffic-simulator";
import {NorthHeightsPedestrianSimulator001} from "./north-heights-pedestrian-simulator-001";
import {pedestrianCrossingClear} from "./north-heights-pedestrian-block-traffic";
import {loadNorthHeightsPedestrianCharacters001,type PedestrianCharacterRenderer001} from "./north-heights-pedestrian-characters-001";
import {PED002_NPC_TOTAL_BYTES} from "./north-heights-pedestrian-asset-manifest-002";
import {NH012_SIMULATION_DT} from "@/game/traffic/nh012-lane-network";
import {createNorthHeightsSedanTraffic009,type NH009SedanTraffic} from "./north-heights-sedan-traffic-009";
import {loadFleetSources,disposeFleetSource} from "@/game/vehicles/cybertruck-glb";
import {fleetVehicle} from "@/game/vehicles/nh-fleet-vehicles";
import type {RealLoadingLedger} from "@/lib/real-loading-ledger";
import {PerformanceWindow,type ProfilePhase} from "@/game/performance/performance-window";
import type {RuntimeMetrics} from "@/game/performance/performance-telemetry";
import {assignNH013SedanPilot} from "@/game/traffic/nh013-sedan-pilot";
import {assignNH013HatchbackPilot} from "@/game/traffic/nh013-hatchback-pilot";
import {assignNH014TaxiPilot,NH014_TAXI_COUNT} from "@/game/traffic/nh014-taxi-pilot";
import {assignNH015KangoPilot,NH015_KANGO_COUNT} from "@/game/traffic/nh015-kango-pilot";
import {normalizeThirdPersonCameraDistance} from "@/ui/menus/settings-state";
import {MobileGpuGate,MobileResolutionBudget} from "@/game/performance/mobile-render-budget";
import {RenderPacer} from "@/game/performance/render-pacing";
import {mobileFleetScale,northHeightsHardwareScale006,northHeightsFrameLimit006} from "./north-heights-presentation-006";
import {touchCameraRadiansPerPixel} from "@/game/input/touch-camera-sensitivity";
import {defaults,type Settings} from "@/ui/menus/settings-state";
import {ProceduralVehicleAudio021} from "@/game/audio/vehicle/procedural-vehicle-audio-021";
import {createFinchLobby004,type FinchLobby004,type FinchElevatorState004} from "./north-heights-finch-lobby-004";
import {createFinchSuite005,type FinchSuite005} from "./north-heights-finch-suite-005";
import {FINCH_START_005} from "./north-heights-finch-intro-005";
import {finchLobbyMinimumCapsuleY006} from "./north-heights-finch-elevator-structure-004";
import {constrainFinchCabinCamera006} from "./north-heights-finch-lobby-004";
import {createNorthHeightsBuildingLifts019,type BuildingLiftFrame019,type BuildingLiftState019}
 from "./north-heights-building-lifts-019";
import {DianeLevel001,readDianeProgress001,type DianeMissionView001} from "./level001-diane-007";
import {createDianeWorldLabel001} from "./level001-diane-label-007";
import {createDianeCarMarker008} from "./level001-diane-car-marker-008";
import type {NorthHeightsMapBuilding011} from "@/ui/hud/north-heights-map-010";

type Control = "forward" | "back" | "left" | "right" | "up" | "down" | "fast";
export interface NorthHeightsInspection {
  greetPedestrian:()=>void;
  press: (control: Control, down: boolean) => void;
  move: (x:number,y:number) => void;
  action: (action:GameAction,pressed:boolean) => void;
  setUiBlocked:(blocked:boolean)=>void;
  applySettings: (settings:Settings) => void;
  setPaused: (paused:boolean) => void;
  reset: () => void;
  setTime: (time: NorthHeightsTime) => void;
  setAtmosphereClock:(minuteOfDay:number,dayIndex:number,speed:number)=>void;
  getAtmosphereStatus:()=>AtmosphereStatus022;
  captureAtmosphere:()=>AtmosphereSnapshot022;
  restoreAtmosphere:(checkpoint:unknown)=>boolean;
  setAtmosphereWeatherMode:(mode:WeatherMode022)=>void;
  setAtmosphereCondition:(condition:WeatherCondition022)=>void;
  setAtmosphereCloudChoice:(choice:CloudChoice022)=>void;
  setAtmosphereFrozen:(frozen:boolean)=>void;
  setMode: (mode: "walk" | "fly") => boolean;
  toggleMachineCamera:()=>boolean;
  playMapCue:(kind:"open"|"close")=>void;
  moveMachineCameraTo:(x:number,z:number)=>boolean;
  toggleSedanAutopilot: () => void;
  driveToFinchHQ: () => boolean;
  travelFinchElevator: (floor?:number) => boolean;
  travelBuildingFloor019:(buildingId:string,floor:number)=>boolean;
  startDianeMission: () => boolean;
  reportDianeMission: () => boolean;
  setReeseHandItem:(item:"hand"|"gun")=>void;
  invasion:(start:boolean)=>boolean;
  setReeseWeapon:(id:"hand"|"m4a1"|"mpx9"|"p19")=>void;
  setReeseAiming:(active:boolean)=>void;
  setFinchTalking:(active:boolean)=>void;
  getTrafficPopulation: () => {vehicles:number;pedestrians:number};
  getRenderBudgetMetrics?:()=>Record<string,number|null>;
  getPerformanceSample?:()=>RuntimeMetrics|null;
  stopPerformanceSampling?:()=>void;
  dispose: () => void;
}
export async function createNorthHeightsCity8(
  canvas: HTMLCanvasElement,
  status: (message: string) => void,
  statistics: (message: string) => void,
  onModeChange?: (mode:"walk"|"fly")=>void,
  onFeedback?: (message:string)=>void,
  onLocationChange?: (location:string)=>void,
  onPoseChange?: (pose:{x:number;z:number})=>void,
  onVehicleChange?: (vehicle:string|null,speed:number)=>void,
  onInteriorChange?: (inside:boolean)=>void,
  onNearbyVehicleChange?: (available:boolean)=>void,
  onFirstPlayableFrame?: ()=>void,
  onElevatorChange?: (state:FinchElevatorState004|null)=>void,
  onFinchProximityChange?: (near:boolean)=>void,
  onDianeMissionChange?: (state:DianeMissionView001)=>void,
  onMapBuildings?: (buildings:readonly NorthHeightsMapBuilding011[])=>void,
  onBuildingLiftChange?: (state:BuildingLiftState019|null)=>void,
  onMachineModeChange?: (active:boolean)=>void,
  diagnostics?:{ledger:RealLoadingLedger;runtime:boolean;trafficVisualsEnabled?:boolean;detailed?:boolean;residentUpperFloors?:boolean;streamBuildings?:boolean;fleetDrawBatches?:boolean;mobileBudget?:boolean;trafficShells?:boolean;gpuQueue?:boolean;adaptiveScale?:boolean;onRenderedFrame?:(at:number,lookLatencyMs:number|null)=>void;onRenderPause?:()=>void},
  onPedestrianNearby?:(near:boolean)=>void,
  onInvasion?:(status:InvasionStatus|null)=>void,
): Promise<NorthHeightsInspection> {
  const trafficFeatures=northHeightsTrafficFeatures();
  const trafficVisualsEnabled=diagnostics?.trafficVisualsEnabled!==false;
  const mobileBudget=diagnostics?.mobileBudget===true;
  configureLocalGameDecoders();
  // Explicit mobile preview: avoid MSAA on the main framebuffer.
  const engine = new Engine(canvas, !mobileBudget, { preserveDrawingBuffer: false, stencil: false }, !mobileBudget);
  const scene = new Scene(engine);
  // Same context Babylon already owns; never create a second context.
  let gpuGate:MobileGpuGate|null=null;
  if(mobileBudget&&diagnostics?.gpuQueue!==false&&engine.webGLVersion===2){
    const gl=canvas.getContext("webgl2");
    if(gl)gpuGate=new MobileGpuGate(gl);
  }
  let adaptive:MobileResolutionBudget|null=null;
  let smoothing:FxaaPostProcess|null=null;
  let scalePending=false;
  const perf=diagnostics?.runtime?new PerformanceWindow(diagnostics.detailed===true):null;
  let perfInstrumentation=perf?new SceneInstrumentation(scene):null;
  let playableDrawn=false,bootReady=false;
  const profileStart=()=>diagnostics?.detailed&&perfInstrumentation&&playableDrawn&&!paused&&!document.hidden?performance.now():null;
  const profileEnd=(kind:ProfilePhase,at:number|null)=>{if(at!==null)perf?.phase(kind,performance.now()-at);};
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  // The engine is a lightweight controller until a real input gesture.
  // No AudioContext or audio asset is created during critical world loading.
  const vehicleAudio=new ProceduralVehicleAudio021(mobile);
  let audioAccumulator=0;
  let districtTimer=0;
  let punchDelay=0,greetingVisible=false;
  function showGreeting(value:boolean){
    if(value!==greetingVisible){greetingVisible=value;onPedestrianNearby?.(value);}
  }
  const streetPlayer=()=>activeReese&&settings.enableCharacter&&mode==="walk"&&!ridingSedanId&&!machineView&&
    !paused&&!uiBlocked&&interiorId===null&&!liftFrame?.traveling&&!genericLiftFrame?.traveling
      ?walk?.physics.playerPosition()??null:null;
  function streetClear(a:{x:number;z:number;id:string}){
    const player=streetPlayer();
    if(!player||!walk)return false;
    const target={id:a.id,x:a.x,y:northHeightsGround(a.x,a.z)+.92,z:a.z};
    if(Math.abs(target.y-player.y)>1.1)return false;
    const ray=new Vector3(target.x-player.x,target.y-player.y,target.z-player.z).normalize();
    return walk.physics.soundContact(player,ray,[target])?.personId===a.id;
  }
  scene.clearColor = new Color4(0.68, 0.78, 0.86, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogDensity = 0.00115;
  scene.fogColor = new Color3(0.67,0.76,0.83);
  scene.shadowsEnabled = false;
  // North Heights controls use analytic collision and canvas gestures, never Babylon mesh picks.
  scene.skipPointerMovePicking = true;
  scene.skipPointerDownPicking = true;
  scene.skipPointerUpPicking = true;
  scene.ambientColor = new Color3(0.66, 0.68, 0.73);
  const hemi = new HemisphericLight("nh001-hemi", new Vector3(0.3, 1, 0), scene);
  hemi.intensity = 1.15;
  const sun = new DirectionalLight("nh001-daylight", new Vector3(-0.6, -1, 0.4), scene);
  sun.intensity = 1.20;
  const sky = createNorthHeightsSky(scene,sun,hemi,mobile);
  const horizon=diagnostics?.streamBuildings?createWorldHorizon(scene,sky.horizonColor,FINCH_START_005.spawn):null;
  const clouds = createNorthHeightsClouds011(scene,mobile);
  const precipitation=createNorthHeightsPrecipitation022(scene,mobile);
  const seedBytes=new Uint32Array(1);
  if(typeof crypto!=="undefined"&&typeof crypto.getRandomValues==="function")
   crypto.getRandomValues(seedBytes);
  else seedBytes[0]=Math.floor(Math.random()*4294967296);
  const atmosphere=new NorthHeightsAtmosphereModel022(seedBytes[0]!);
  // Sky is a camera-independent scene resource, never regenerated on looking up.
  scene.onBeforeRenderObservable.add(()=>{
   if(paused)return;
   const dt=renderDt;
   const profileAt=profileStart();
   atmosphere.advance(dt);
   const state=atmosphere.render;
   const lightning=precipitation.update(state,Boolean(interiorId));
   vehicleAudio.weather?.update(state,lightning,Boolean(interiorId),Boolean(ridingSedanId),dt);
   clouds.update(state,dt,settings.quality,lightning);
   profileEnd("atmosphere",profileAt);
  });
  // Start conservatively; shared GTD graphics settings are applied immediately
  // after the route hydrates localStorage (not via a new preferences system).
  engine.setHardwareScalingLevel(mobileBudget?1.5:mobile ? 1.75 : 1.1);
  const camera = new FreeCamera("nh001-fly-camera", new Vector3(0, 10, -20), scene);
  camera.minZ = 0.1;
  camera.maxZ = 10000;
  camera.fov = 1.05;
  scene.activeCamera = camera;
  const held = new Set<Control>();
  const keys = new Set<string>();
  let settings:Settings=defaults;
  let paused=false,uiBlocked=false,analog={x:0,y:0},keyboardUsed=false;
  const renderPacer=new RenderPacer();
  let renderDt=1/60,pendingLookAt:number|null=null;
  let yaw = 0, pitch = 0, closed = false;
  let firstPersonCameraActive=false;
  let reeseAiming=false;
  let savedFirstPersonOrbit={yaw:Math.PI,pitch:0};
  let buildingGeometry:NorthHeightsGenerated|null=null;
  let treeHandle: {dispose:()=>void;update:(camera:Vector3,dt:number)=>void} | null = null;
  let lampHandle:NorthHeightsLampRenderer012|null=null;
  let lampTime:NorthHeightsTime="dusk";
  let walk:NorthHeightsWalk005|null=null;
  let cameraBlockers:CameraBox[]=[];
  let traffic:NH012TrafficSimulator|null=null;
  let finchLobby:FinchLobby004|null=null;
  let finchSuite:FinchSuite005|null=null;
  let lastFinchNear=false;
  let liftFrame:ReturnType<FinchLobby004["update"]>|null=null;
  let buildingLifts:ReturnType<typeof createNorthHeightsBuildingLifts019>|null=null;
  let genericLiftFrame:BuildingLiftFrame019|null=null;
  let liftCollisionDisabled=false;
  let finchArrivedAnnounced=false;
  let traffic3D:NH009SedanTraffic|null=null;
  let trafficAccumulator=0,visibleTrafficCars=0,visibleAuthenticCars=0;
  let syncBlockTraffic:(()=>void)|null=null;
  const pinnedTrafficAgents=new Set<string>();
  let trafficRenderStats={resident:0,culled:0,full:0,medium:0,distant:0,renderMs:0};
  const solidVehicleHandles=new Map<string,{
    update:(pose:{x:number;y:number;z:number;heading:number})=>void;
    dispose:()=>void;
  }>();
  let pedestrians:NorthHeightsPedestrianSimulator001|null=null;
  const streetPeople=()=>pedestrians?.blockLocal?pedestrians.agents.filter(a=>
    a.state!=="inside"&&pedestrianCharacters?.isPresented(a.id)):[];
  const reactions=new StreetReactions((a,cue)=>{
    const y=northHeightsGround(a.x,a.z);
    if(cue==="greet")vehicleAudio.greet(a,y);
    else vehicleAudio.pedestrians?.play(a,y,cue);
  });
  let pedestrianAccumulator=0;
  let pedestrianCharacters:PedestrianCharacterRenderer001|null=null;
  let pedestrianLoading=false,pedestrianLoadError="";
  let dianeLevel:DianeLevel001|null=null;
  let dianeLabel:ReturnType<typeof createDianeWorldLabel001>|null=null;
  let dianeCarMarker:ReturnType<typeof createDianeCarMarker008>|null=null;
  /** SDN-001: passenger association with an EXISTING NH-012 agent, not a car actor. */
  let ridingSedanId:string|null=null;
  let rideLastHeading=0;
  let trafficWheelbase=2.8,trafficTrack=1.62;
  const ridingAgent=()=>ridingSedanId
    ?traffic?.agents.find(agent=>agent.id===ridingSedanId)??null:null;
  const vehicleLabel=(agent:NH012Agent|null|undefined)=>fleetVehicle(agent?.modelId??"")?.name??"Sedan";
  const sedanRoadPosition=(agent:NH012Agent)=>{
    const model=fleetVehicle(agent.modelId);
    const road=sampleTrafficVehicleRoadPose013({
      x:agent.x,z:agent.z,heading:agent.heading,
      wheelbase:model?.wheelbase??trafficWheelbase,track:model?.track??trafficTrack,ground:northHeightsGround,
    });
    return {x:agent.x,y:road.y,z:agent.z};
  };
  const movingCandidates=()=>traffic?.agents.map(agent=>({
    id:agent.id,pose:sedanRoadPosition(agent),
  }))??[];
  let interiorId:string|null=null;
  let buildingInteriors:readonly {id:string;position:{x:number;z:number};
    overrides?:{width?:number;depth?:number;floors?:number;floorHeight?:number}}[]=[];
  let lastLocationStreet:string|undefined;
  let lastLocationText="";
  let locationTick=0;
  let actor:ReturnType<typeof createReesePlayer001>|null=null;
  let humanoid:LoadedMeridiaCharacter|null=null;
  let mode:"walk"|"fly"="walk";
  let machineView=false;
  let savedOrbit={yaw:Math.PI,pitch:0};
  const characterAudio=new CharacterAudioState();
  let hornCheck=0;
  let headingYaw=Math.PI;
  let physicsAccumulator=0;
  const footSpawn={...FINCH_START_005.spawn};
  let lastGrounded=false;
  let lastTravelSpeed=0;
  const initialYaw = Math.PI, initialPitch = 0;
  let dragPointer: number | null = null, lastX = 0, lastY = 0;
  let frames = 0;
  const driveToFinchHQ=():boolean=>{
    if(!ridingSedanId||!traffic){onFeedback?.("Enter a traffic vehicle before selecting Finch HQ");return false;}
    if(dianeLevel?.stage==="follow"||dianeLevel?.stage==="observe"){
      onFeedback?.("Finish observing Diane before selecting Finch HQ");return false;
    }
    const result=traffic.beginFinchTargetDrive003(ridingSedanId);
    if(!result.ok){onFeedback?.(result.reason);return false;}
    finchArrivedAnnounced=false;
    onVehicleChange?.(vehicleLabel(ridingAgent())+" · Finch route",ridingAgent()?.speed??0);
    onFeedback?.("Driving to Finch HQ · roadside destination selected");
    clearKeys();return true;
  };
  const toggleSedanAutopilot=()=>{
    if(!ridingSedanId||!traffic)return;
    if(traffic.targetDriveStatus003(ridingSedanId)!=="none"){
      traffic.clearTargetDrive003(ridingSedanId);finchArrivedAnnounced=false;
      onFeedback?.("Finch route cancelled · traffic autopilot restored");return;
    }
    if(traffic.isManualDriving(ridingSedanId)){
      if(!traffic.endManualDriving()){
        onFeedback?.("Return to a forward-facing road lane before engaging autopilot");
        return;
      }
      onFeedback?.("Autopilot restored · traffic rules active");
    }else{
      traffic.beginManualDriving(ridingSedanId);
      onFeedback?.("Free steering · off-road enabled · buildings remain solid");
    }
    const agent=ridingAgent();
    if(agent)onVehicleChange?.(traffic.isManualDriving(agent.id)
      ?vehicleLabel(agent)+" · Manual":vehicleLabel(agent)+" · Autopilot",agent.speed);
  };
  // Stage 6: directional input is continuous rather than junction-gated.
  // Steering is computed at 20Hz using actual signed velocity.
  const keyDown = (event: KeyboardEvent) => {
    if(paused||uiBlocked)return;
    if (["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Space"].includes(event.code)) event.preventDefault();
    // Invoke resume() in keyboard gesture context (browser autoplay policy).
    vehicleAudio.unlockFromGesture();
    keyboardUsed=true;
    if(event.code==="KeyV"&&!settings.enableCharacter){
      if(!event.repeat)controller.action("fly",true);
      return;
    }
    if(event.code==="KeyF"){
      if(!event.repeat)toggleVehicle();
      return;
    }
    if(event.code==="KeyC"){
      if(!event.repeat)controller.action("combat",true);
      return;
    }
    if(event.code==="KeyG"){
      if(!event.repeat)controller.toggleMachineCamera();
      return;
    }
    if(event.code==="KeyP"&&ridingSedanId){
      if(!event.repeat)toggleSedanAutopilot();
      return;
    }
    keys.add(event.code);
  };
  const keyUp = (event: KeyboardEvent) => {
    keys.delete(event.code);
    if(event.code==="KeyC")controller.action("combat",false);
  };
  const clearKeys = () => {
    actor?.setCombatHeld(false);
    keys.clear();held.clear();analog={x:0,y:0};dragPointer=null;pendingLookAt=null;
    // Lost focus, pause, and exit must clear ALL manual pedal requests.
    traffic?.setDriverBrake(null,false);
    traffic?.setDriverThrottle(null,0);
    if(ridingSedanId)traffic?.setManualPedals(ridingSedanId,0,0);
  };
  const pointerDown = (event: PointerEvent) => {
    if(paused||uiBlocked||dragPointer !== null) return;
    vehicleAudio.unlockFromGesture();
    dragPointer = event.pointerId; lastX = event.clientX; lastY = event.clientY;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
  };
  const pointerMove = (event: PointerEvent) => {
    if(paused||uiBlocked||dragPointer !== event.pointerId) return;
    const dx = event.clientX - lastX, dy = event.clientY - lastY;
    lastX = event.clientX; lastY = event.clientY;
    const touch=event.pointerType==="touch"||event.pointerType==="pen";
    const gain=touch ? touchCameraRadiansPerPixel(settings.touchSensitivity) :
      .004*Math.max(.15,settings.sensitivity/50);
    if(touch&&(dx!==0||dy!==0)&&pendingLookAt===null){
      const now=performance.now();
      pendingLookAt=event.timeStamp>=0&&event.timeStamp<=now?event.timeStamp:now;
    }
    event.preventDefault();
    yaw += dx*gain;
    pitch=clampNorthHeightsPitch(pitch + northHeightsPointerPitchDelta(dy,gain,settings.invertY));
  };
  const pointerUp = (event: PointerEvent) => {
    if (dragPointer === event.pointerId) dragPointer = null;
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };
  const applyBudgetScale=()=>{
    const rect=canvas.getBoundingClientRect();
    const display={dpr:window.devicePixelRatio||1,coarse:mobile,
      width:rect.width||innerWidth,height:rect.height||innerHeight};
    const scale=mobileBudget?mobileFleetScale(settings,display,adaptive?.multiplier):
      northHeightsHardwareScale006(settings,display);
    if(Math.abs(engine.getHardwareScalingLevel()-scale)>.00001)engine.setHardwareScalingLevel(scale);
    else engine.resize();
  };
  const applyGraphics=()=>{
    if(closed)return;
    if(mobileBudget&&settings.renderClarity==="Auto"&&diagnostics?.adaptiveScale===true)
      adaptive??=new MobileResolutionBudget(1,1.15,1);
    else adaptive=null;
    scalePending=false;
    applyBudgetScale();
    const smooth=mobileBudget&&(settings.quality==="High"||settings.quality==="Ultra");
    if(smooth&&!smoothing)smoothing=new FxaaPostProcess("North Heights edge smoothing",1,camera);
    if(!smooth&&smoothing){smoothing.dispose(camera);smoothing=null;}
    // North Heights has no shadow generators yet; preserve South Ward's
    // saved preference for when shadow-casting is implemented.
    scene.shadowsEnabled=settings.shadows;
    scene.fogDensity=settings.quality==="Low"?.0018:.00115;
  };
  const resize=()=>{applyGraphics();};
  const updateLocation=(force=false)=>{
    if(!walk)return;
    const passenger=ridingAgent();
    const player=passenger?sedanRoadPosition(passenger):walk.physics.playerPosition();
    onPoseChange?.({x:player.x,z:player.z});
    const inside= !ridingSedanId&&mode==="walk"
      ?buildingInteriors.find(lot=>{
        const w=lot.overrides?.width??12,d=lot.overrides?.depth??12;
        return Math.abs(player.x-lot.position.x)<w/2-.35&&
          Math.abs(player.z-lot.position.z)<d/2-.35;
      })?.id??null:null;
    if(inside!==interiorId){interiorId=inside;onInteriorChange?.(inside!==null);}
    const location=northHeightsLocationAt(player,lastLocationStreet);
    lastLocationStreet=location.streetId;
    if(force||lastLocationText!==location.text){
      lastLocationText=location.text;
      onLocationChange?.(location.text);
    }
  };
  const wantsFirstPerson=()=>Boolean(settings.firstPersonShooting&&settings.enableCharacter&&actor&&
      mode==="walk"&&!ridingSedanId&&!machineView&&!paused&&
      !liftFrame?.cameraCabin&&!genericLiftFrame?.cameraCabin&&
      !liftFrame?.traveling&&!genericLiftFrame?.traveling);
  const setCameraAt=(player:{x:number;y:number;z:number})=>{
    const firstPerson=wantsFirstPerson();
    if(firstPerson&&!firstPersonCameraActive){
      // First-person starts along Reese's current heading.
      savedFirstPersonOrbit={yaw,pitch};
      yaw=headingYaw;
    }else if(!firstPerson&&firstPersonCameraActive){
      // Keep the last aim bearing on Reese and return to the saved orbit.
      headingYaw=yaw;
      yaw=savedFirstPersonOrbit.yaw;
      pitch=savedFirstPersonOrbit.pitch;
    }
    firstPersonCameraActive=firstPerson;
    if(mode==="walk"&&!ridingSedanId&&!machineView){
      if(firstPerson||reeseAiming)headingYaw=yaw;
      if(activeReese&&actor)actor.anchor.rotation.y=headingYaw;
      else if(humanoid)humanoid.root.rotation.y=headingYaw;
    }
    actor?.setFirstPersonPresentation(camera,firstPerson);
    actor?.setAimDirection(yaw,pitch);
    if(firstPerson){
      // Rapier's player position is the capsule centre (.92m above the feet).
      // Reese is 1.78m tall; +.68m places the camera near the measured eye line.
      const eye=new Vector3(player.x,player.y+.68,player.z);
      camera.position.copyFrom(eye);
      const direction=new Vector3(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),
        Math.cos(yaw)*Math.cos(pitch));
      camera.setTarget(eye.add(direction));
      return;
    }
    const computed=resolveNorthHeightsThirdPersonCamera(
      player,yaw,pitch,normalizeThirdPersonCameraDistance(settings.thirdPersonCameraDistanceMeters),
      northHeightsGround,
      // Third-person camera cannot collide with its own glass HQ tower AABB.
      Math.abs(player.x-46.002)<12.2&&Math.abs(player.z+94.18)<18.2
        ?cameraBlockers.filter(box=>Math.abs(box.x-46.002)>1||Math.abs(box.z+94.18)>1)
        :cameraBlockers,
    );
    // Camera remains strictly inside glass walls/ceiling while the player
    // occupies the lift, including its closing, travel, opening and idle states.
    const inside=liftFrame?.cameraCabin??genericLiftFrame?.cameraCabin??null;
    let p=inside?constrainFinchCabinCamera006(computed.position,inside):computed.position;
    if(!inside&&!ridingSedanId&&mode==="walk"){
      const room=buildingInteriors.find(lot=>{
        const w=lot.overrides?.width??12,d=lot.overrides?.depth??12;
        const fh=lot.overrides?.floorHeight??3.1, floors=lot.overrides?.floors??1;
        const groundY=northHeightsGround(lot.position.x,lot.position.z);
        const withinHeight=player.y>=groundY-.3&&
          player.y<groundY+fh*floors+.25;
        return withinHeight&&Math.abs(player.x-lot.position.x)<w/2-.4&&
          Math.abs(player.z-lot.position.z)<d/2-.4;
      });
      if(room){
        const w=room.overrides?.width??12,d=room.overrides?.depth??12;
        const fh=room.overrides?.floorHeight??3.1;
        const base=northHeightsGround(room.position.x,room.position.z)+.27;
        // The camera is bounded by the containing room, not by a large
        // external collision sphere, so roof/floor cannot be peeked through.
        const floorIndex=Math.max(0,Math.min((room.overrides?.floors??1)-1,
          Math.round((player.y-.92-base)/fh)));
        // Every upper-level physical slab begins at +.87m, not +.27m.
        // A camera using the ground-floor offset can otherwise see below it.
        const slab=floorIndex===0?base:
          northHeightsGround(room.position.x,room.position.z)+.87+floorIndex*fh;
        const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
        p={
          x:clamp(p.x,room.position.x-w/2+.55,room.position.x+w/2-.55),
          y:clamp(p.y,slab+.42,slab+fh-.36),
          z:clamp(p.z,room.position.z-d/2+.55,room.position.z+d/2-.55),
        };
      }
    }
    camera.position.set(p.x,p.y,p.z);
    // Look skyward while preserving the grounded camera position and cabin limits.
    const look=inside||interiorId?computed.target:northHeightsSkyLookTarget(p,computed.target,yaw,pitch);
    camera.setTarget(new Vector3(look.x,look.y,look.z));
  };
  const boundActor=()=>{
    if(!walk)return;
    const point=walk.physics.playerPosition();
    const limited=clampNorthHeightsActorXZ(point.x,point.z);
    // Player capsule centre is .92m above foot support; never put flight
    // beneath the local ridge, even on boundary transitions.
    const minY=finchLobbyMinimumCapsuleY006(limited.x,limited.z,northHeightsGround)
      ??northHeightsGround(limited.x,limited.z)+.92+.12;
    if(limited.x!==point.x||limited.z!==point.z||point.y<minY){
      const target={x:limited.x,y:Math.max(minY,point.y),z:limited.z};
      if(walk.floorResidency?.prepare(target)===false)return;
      walk.physics.setPlayerPosition(target);
    }
  };
  canvas.addEventListener("pointerdown", pointerDown);
  canvas.addEventListener("pointermove", pointerMove);
  canvas.addEventListener("pointerup", pointerUp);
  canvas.addEventListener("pointercancel", pointerUp);
  canvas.addEventListener("lostpointercapture", pointerUp);
  window.addEventListener("keydown", keyDown, { passive: false });
  window.addEventListener("keyup", keyUp);
  window.addEventListener("blur", clearKeys);
  window.addEventListener("resize", resize);
  const history=resourceHistory(scene,
    ()=>ridingAgent()??walk?.physics.playerPosition()??camera.position,
    ()=>({appearances:pedestrianCharacters?.loadedAppearances??0,evictions:pedestrianCharacters?.evictedAppearances??0}));
  const companion=new CompanionTrail({x:0,y:0,z:0},Math.PI);
  const companionClock=new FootstepClock();
  let activeReese=true;
  let takingOff=0,fallSpeed=0,companionAirborne=false;
  let shoulder=1;
  const surfaceAt=(p:Vec3)=>{
    if(liftFrame?.cameraCabin||genericLiftFrame?.cameraCabin)return "metal";
    if(interiorId===FINCH_START_005.buildingId&&liftFrame?.state?.currentFloor===3)return "wood";
    if(interiorId!==null)return "tiles";
    return axleSurface(p.x,p.z);
  };
  // Use the same road and parking boundaries as pedestrian contacts.
  const axleSurface=(x:number,z:number)=>{
    if(NORTH_HEIGHTS_PARKING_LOTS_010.some(lot=>
      Math.abs(x-lot.x)<=lot.width/2&&Math.abs(z-lot.z)<=lot.depth/2))return "concrete";
    const ground=northHeightsFootSurface(x,z,false);
    return ground==="grass"||ground==="pavement"?ground:"asphalt";
  };
  const clearCompanion=(p:Vec3)=>!!walk&&walk.physics.isPlayerPositionClear({...p,y:p.y+.04});
  const findPartnerSpace=(at:Vec3,angle:number)=>{
    if(!walk)return null;
    for(const offset of [1.95,-1.95,1.4,-1.4,Math.PI,0]){
      const x=at.x+1.65*Math.sin(angle+offset),z=at.z+1.65*Math.cos(angle+offset);
      const hit=walk.physics.probeGround({x,y:at.y+.55,z},2.6);
      if(!hit||hit.normal.y<.65)continue;
      const spot={x,y:hit.y+.94,z};
      if(cameraBlockers.some(b=>spot.y<b.y+b.halfY&&
          Math.abs(spot.x-b.x)<b.halfX&&Math.abs(spot.z-b.z)<b.halfZ))continue;
      if(clearCompanion(spot))return spot;
    }
    return null;
  };
  const poseWalker=(reese:boolean,p:Vec3,angle:number,speed:number,dt:number)=>{
    if(!actor||!humanoid)return;
    if(reese)actor.updateControlled(p,angle,speed,dt,speed>5,true,0);
    else{
      humanoid.root.position.copyFromFloats(p.x,p.y,p.z);
      humanoid.root.rotation.y=angle;
      humanoid.updateAnimation({correctedPlanarSpeed:speed,rawGrounded:true,
        intentMagnitude:speed>.1?1:0,sprintRequested:speed>5,jumpAscending:false,dt});
    }
  };
  const followPartner=(dt:number)=>{
    if(!walk||!actor||!humanoid)return;
    const vehicle=ridingAgent();
    const lead=vehicle?sedanRoadPosition(vehicle):walk.physics.playerPosition();
    const direction=vehicle?.heading??headingYaw;
    const target={x:lead.x,y:lead.y,z:lead.z};
    if(companionAirborne){
      // When changing control in the air, let the soldier descend from its own pose.
      const p=companion.position;
      const amount=Math.min(.1,dt)*6;
      const hit=walk.physics.probeGround(p,amount+.96);
      if(!hit&&p.y>northHeightsGround(p.x,p.z)+1.04){
        p.y-=amount;
        humanoid.root.position.copyFromFloats(p.x,p.y,p.z);
        humanoid.updateFlightAnimation({forward:false,backward:false,left:false,right:false,
          ascending:false,descending:true,accelerated:false,dt});
        return;
      }
      if(hit)p.y=hit.y+.94;
      companionAirborne=false;
    }
    const airborne=mode==="fly"||!lastGrounded;
    if(vehicle||airborne){
      // Reese follows the ground route under the soldier. Never copy flight altitude.
      target.y=northHeightsGround(target.x,target.z)+1.04;
    }
    // Offset the trail when possible so the follower does not fill the rear camera.
    if(!vehicle&&lastTravelSpeed>.3&&!machineView){
      const lateral={x:target.x+Math.cos(direction)*shoulder*1.17,
        z:target.z-Math.sin(direction)*shoulder*1.17,y:target.y};
      if(clearCompanion(lateral))Object.assign(target,lateral);
    }
    const cabin=liftFrame?.cameraCabin??genericLiftFrame?.cameraCabin;
    let speed=0;
    if(cabin){
      companion.reset({...target,x:cabin.x+(target.x>cabin.x?-.55:.55)},direction);
    }else{
      const far=companion.needsRecovery(target);
      const vertical=Math.abs(companion.position.y-target.y)>1.6;
      if(far||vertical){
        const spot=findPartnerSpace(target,direction);
        if(spot)companion.reset(spot,direction);
      }
      speed=companion.follow(target,Math.min(.1,dt),vehicle?4.8:1.6,clearCompanion);
    }
    const p=companion.position;
    poseWalker(!activeReese,p,companion.yaw,speed,dt);
    const avatar=activeReese?humanoid:actor;
    const side=speed>.3?avatar.sampleFootstep(companionClock):companionClock.reset();
    if(side!==null&&!machineView){
      const distance=Math.hypot(p.x-lead.x,p.y-lead.y,p.z-lead.z);
      if(distance<15)vehicleAudio.playCharacterCue({kind:"step",side,
        strength:speed>5?.85:.55,surface:surfaceAt(p)},.34/Math.max(1,distance/2));
    }
  };
  let squad:Awaited<ReturnType<typeof loadSquad>>;
  let generation=0,invading=false,showArmor=0;
  const endInvasion=()=>{
    generation++;showArmor=0;
    squad?.dispose();squad=undefined;
    if(invading&&!closed){
      humanoid?.root.setEnabled(!ridingSedanId);
      if(walk&&activeReese)setActiveCharacter(true,true);
      onInvasion?.(null);
    }
    invading=false;
  };
  const setActiveCharacter=(enabled:boolean,init=false)=>{
    if(!actor||!humanoid||!walk)return;
    const current=walk.physics.playerPosition();
    if(init){
      companionAirborne=false;
      companion.reset(findPartnerSpace(current,headingYaw)??{...current,x:current.x+1.4},headingYaw);
    }else if(activeReese!==enabled){
      if(ridingSedanId||liftFrame?.traveling||genericLiftFrame?.traveling)return;
      const next=companion.position;
      const destination=clearCompanion(next)?next:findPartnerSpace(next,companion.yaw);
      if(!destination||!walk.transfer(destination))return;
      const nextYaw=companion.yaw;
      companion.reset(current,headingYaw);
      headingYaw=yaw=nextYaw;
      companionAirborne=enabled&&(mode==="fly"||!lastGrounded);
      if(mode==="fly"){
        mode="walk";onModeChange?.("walk");
      }
      actor.setAiming(false);actor.setLowCrouch(false);actor.setCombatHeld(false);
      actor.setFirstPersonPresentation(camera,false);
      firstPersonCameraActive=false;reeseAiming=false;
      clearKeys();physicsAccumulator=0;lastTravelSpeed=0;fallSpeed=0;
      lastGrounded=true;characterAudio.reset();companionClock.reset();vehicleAudio.quietMotion();
    }
    activeReese=enabled;
    const lead=walk.physics.playerPosition();
    shoulder=Math.sign((companion.position.x-lead.x)*Math.cos(headingYaw)-
      (companion.position.z-lead.z)*Math.sin(headingYaw))||1;
    actor.setDrivingHidden(!!ridingSedanId&&enabled);
    humanoid.root.setEnabled(!ridingSedanId||enabled);
    if(!ridingSedanId){
      poseWalker(enabled,walk.physics.playerPosition(),headingYaw,0,1/60);
      poseWalker(!enabled,companion.position,companion.yaw,0,1/60);
      if(!machineView)setCameraAt(walk.physics.playerPosition());
    }
  };
  const soundVisibility=()=>{
    vehicleAudio.setHidden(document.hidden);
    if(document.hidden){perf?.pause();renderPacer.reset();adaptive?.resetTiming();pendingLookAt=null;history.pause();diagnostics?.onRenderPause?.();}
    if(document.hidden){characterAudio.reset();actor?.setCombatHeld(false);actor?.clearCombatFX();}
  };
  document.addEventListener("visibilitychange",soundVisibility);
  soundVisibility();
  scene.onBeforeRenderObservable.add(() => {
    const dt=renderDt;
    if(paused)return;
    // Stage 5: the existing NH-012 agent accepts continuous signed manual
    // pedal authority. First movement input engages manual mode; release
    // coasts to a stop instead of reverting to AI. Press P to restore AI.
    const gamepad=typeof navigator.getGamepads==="function"?navigator.getGamepads()[0]:null;
    const gamepadForward=Math.max(0,-(gamepad?.axes[1]??0));
    const gamepadBrake=Math.max(0,gamepad?.axes[1]??0);
    const passengerBrake=!!ridingSedanId&&(
      keys.has("ArrowDown")||keys.has("KeyS")||held.has("back")||analog.y>.45||gamepadBrake>.45
    );
    const passengerThrottle=ridingSedanId?Math.max(
      Number(keys.has("ArrowUp")||keys.has("KeyW")||held.has("forward")),
      Math.max(0,-analog.y),gamepadForward,
    ):0;
    const steerRequest=Math.max(-1,Math.min(1,
      Number(keys.has("ArrowRight")||keys.has("KeyD")||held.has("right"))-
      Number(keys.has("ArrowLeft")||keys.has("KeyA")||held.has("left"))+
      analog.x+(Math.abs(gamepad?.axes[0]??0)>.18?(gamepad?.axes[0]??0):0)));
    if(ridingSedanId&&traffic&&(passengerBrake||passengerThrottle>0||Math.abs(steerRequest)>.12)&&
       !traffic.isManualDriving(ridingSedanId)){
      if(traffic.targetDriveStatus003(ridingSedanId)!=="none")
        onFeedback?.("Finch route cancelled · manual steering engaged");
      traffic.beginManualDriving(ridingSedanId);
    }
    if(ridingSedanId&&traffic?.isManualDriving(ridingSedanId)){
      traffic.setManualPedals(ridingSedanId,passengerThrottle,Number(passengerBrake));
      traffic.setManualSteering(ridingSedanId,steerRequest);
      traffic.setDriverBrake(null,false);
      traffic.setDriverThrottle(null,0);
    }else{
      traffic?.setDriverBrake(ridingSedanId,passengerBrake);
      traffic?.setDriverThrottle(ridingSedanId,passengerThrottle);
    }
    if(traffic&&traffic3D){
      const profileAt=profileStart();
      trafficAccumulator=Math.min(.15,trafficAccumulator+dt);
      let steps=0;
      while(trafficAccumulator>=NH012_SIMULATION_DT-1e-7&&steps<3){
        syncBlockTraffic?.();
        traffic.step();
        trafficAccumulator-=NH012_SIMULATION_DT;
        steps++;
      }
      if(profileAt!==null)perf?.ticks("traffic",steps);
      profileEnd("traffic_sim",profileAt);
      if(steps){
        // Physics blockers follow the SAME simulation pose as the LOD meshes.
        for(const agent of traffic.agents){
          const hull=solidVehicleHandles.get(agent.id);
          if(!hull)continue;
          const p=sedanRoadPosition(agent);
          hull.update({x:p.x,y:p.y,z:p.z,heading:agent.heading});
        }
        walk?.physics.commitSolidTrafficPositions();
      }
    }
    const liftPassenger=!ridingSedanId&&mode==="walk"&&walk
      ?walk.physics.playerPosition():null;
    liftFrame=finchLobby?.update(liftPassenger,dt)??null;
    genericLiftFrame=buildingLifts?.update(liftPassenger,dt)??null;
    const liftOverride=liftFrame?.positionOverride??genericLiftFrame?.positionOverride??null;
    const liftTraveling=Boolean(liftFrame?.traveling||genericLiftFrame?.traveling);
    if(liftOverride&&walk){
      if(!liftCollisionDisabled){
        walk.physics.setPlayerCollisionEnabled(false);liftCollisionDisabled=true;
      }
      walk.physics.setPlayerPosition(liftOverride);
      // Generic lift's last override already reports not traveling; it must
      // publish the new deck before that frame's walking can resume.
      if(!liftTraveling&&walk.floorResidency?.hasLiftPins){
       if(!walk.floorResidency.finishLift(liftOverride))return;
       walk.physics.setPlayerCollisionEnabled(true);liftCollisionDisabled=false;
      }
    }else if(!liftTraveling&&walk){
      // Destination stays pinned until the final physical pose is safe, before
      // reenabling the capsule. On failure do not allow unsupported walking.
      if(walk.floorResidency?.hasLiftPins&&
       !walk.floorResidency.finishLift(walk.physics.playerPosition()))return;
      if(liftCollisionDisabled){walk.physics.setPlayerCollisionEnabled(true);liftCollisionDisabled=false;}
    }
    // Rooms exist as lightweight plans; actual Floor 3 furniture, lights and
    // Rapier props are mounted only when Reese occupies the destination.
    // Never load furnished floors during elevator transit or driving.
    finchSuite?.updateInterior(
      !ridingSedanId&&mode==="walk"&&walk?walk.physics.playerPosition():null,
      liftTraveling,
    );
    if(pedestrians){
      const profileAt=profileStart();
      pedestrianAccumulator=Math.min(.15,pedestrianAccumulator+dt);
      let pedSteps=0;
      while(pedestrianAccumulator>=.05-1e-7&&pedSteps++<3){
        if(pedestrians.blockLocal&&pedestrianCharacters&&walk){
          const player=ridingAgent()??walk.physics.playerPosition();
          pedestrians.updateBlockTraffic(player,pedestrianCharacters.prepareAppearance);
          const crowd=streetPeople();
          const reese=streetPlayer();
          if(punchDelay>0&&((punchDelay-=.05)<=1e-6||!reese)){
            punchDelay=0;
            const victim=reese&&streetTarget(crowd,reese,streetClear,headingYaw);
            if(victim&&reese)reactions.punch(pedestrians,victim,reese);
          }
          reactions.tick(crowd,reese,.05,streetClear,()=>{
            actor?.receivePunch();vehicleAudio.playPunch();
          });
          showGreeting(!!reese&&!!streetTarget(crowd,reese,streetClear));
          vehicleAudio.pedestrians?.follow(crowd,northHeightsGround);
        }
        pedestrians.step(.05);pedestrianAccumulator-=.05;
        if(profileAt!==null)perf?.ticks("pedestrian",1);
      }
      profileEnd("pedestrian_sim",profileAt);
      // Before Reese's next Rapier movement, register nearby NPC capsules.
      if(walk){
        walk.physics.syncNearbyPedestrians(pedestrians.agents
          .filter(a=>!fallen(a)&&a.state!=="inside"&&(!pedestrians?.blockLocal||pedestrianCharacters?.isPresented(a.id)))
          .map(a=>({id:a.id,x:a.x,y:northHeightsGround(a.x,a.z)+.92,z:a.z})));
      }
      const driven=ridingAgent();
      const missionPlayer=driven
        ?{x:driven.x,y:northHeightsGround(driven.x,driven.z)+.92,
           z:driven.z,inCar:true,speed:driven.speed}
        :mode==="walk"&&walk
          ?{...walk.physics.playerPosition(),inCar:false,speed:lastTravelSpeed}
          :null;
      dianeLevel?.tick(dt,missionPlayer,yaw,northHeightsGround);
    }
    // Detect a pedestrian in the forward swept corridor of an approaching
    // car; horn only when obstructed, with one burst per car cooldown.
    hornCheck+=dt;
    if(hornCheck>=.30&&traffic&&pedestrians&&vehicleAudio.isUnlocked){
      hornCheck=0;
      const visiblePeople=pedestrians.agents.filter(p=>!fallen(p)&&p.state!=="inside"&&
        (!pedestrians?.blockLocal||pedestrianCharacters?.isPresented(p.id)));
      const reese=!ridingSedanId&&walk?walk.physics.playerPosition():null;
      let hornCount=0;
      for(const car of traffic.agents){
        if(car.speed<.25||hornCount>=2)continue;
        if(Math.hypot(car.x-camera.position.x,car.z-camera.position.z)>65)continue;
        const people=reese?[...visiblePeople,{id:"reese",x:reese.x,z:reese.z}]:visiblePeople;
        for(const person of people){
          const dx=person.x-car.x,dz=person.z-car.z;
          const forward=dx*Math.sin(car.heading)+dz*Math.cos(car.heading);
          const side=Math.abs(dx*Math.cos(car.heading)-dz*Math.sin(car.heading));
          if(forward>1.45&&forward<Math.max(4.5,car.speed*1.3+3)&&side<1.55){
            if(vehicleAudio.playHorn(car.id,car.x,northHeightsGround(car.x,car.z),car.z)){
              hornCount++;
              if(person.id!=="reese")pedestrians.signalHorn(person.id);
            }
            break;
          }
        }
      }
    }
    if(activeReese!==settings.enableCharacter&&!ridingSedanId&&!liftTraveling)
      setActiveCharacter(settings.enableCharacter);
    const key=(code:string)=>keys.has(code),active=(button:Control)=>held.has(button);
    const pad=typeof navigator.getGamepads==="function" ? navigator.getGamepads()[0] : null;
    const stickX=pad&&Math.abs(pad.axes[0]??0)>.18?(pad.axes[0]??0):0;
    const stickY=pad&&Math.abs(pad.axes[1]??0)?-(pad.axes[1]??0):0;
    const x=Math.max(-1,Math.min(1,
      Number(active("right")||key("ArrowRight")||key("KeyD"))-
      Number(active("left")||key("ArrowLeft")||key("KeyA"))+analog.x+stickX));
    const z=Math.max(-1,Math.min(1,
      Number(active("forward")||key("ArrowUp")||key("KeyW"))-
      Number(active("back")||key("ArrowDown")||key("KeyS"))-analog.y+stickY));
    const ascend=active("up")||key("Space");
    const fast=(active("fast")||key("ShiftLeft")||key("ShiftRight"))&&!actor?.lowCrouch;
    // Save/restore the orbit before deriving screen-relative movement axes.
    if(walk&&mode==="walk"&&!ridingSedanId&&!machineView&&firstPersonCameraActive!==wantsFirstPerson())
      setCameraAt(walk.physics.playerPosition());
    const heading=new Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const side=new Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    if(ridingSedanId||machineView||liftFrame?.traveling||genericLiftFrame?.traveling||mode!=="walk")characterAudio.reset();
    if(ridingSedanId&&walk){
      // Accepted Stage 1 passenger view with Stage 2 braking and Stage 3
      // throttle routed to NH-012. No second Sedan actor or replacement wheels.
      const agent=ridingAgent();
      if(agent){
        if(dragPointer===null)yaw+=trafficHeadingDelta(rideLastHeading,agent.heading);
        rideLastHeading=agent.heading;
        const p=sedanRoadPosition(agent);
        walk.floorResidency?.prepare({x:p.x,y:p.y+1,z:p.z});
        setCameraAt({x:p.x,y:p.y+1.0,z:p.z});
      }
    }else if((liftFrame?.traveling||genericLiftFrame?.traveling)&&mode==="walk"&&walk&&actor&&humanoid){
      // Suspend gravity and walking inputs while the glass lift is active.

      physicsAccumulator=0;lastGrounded=true;lastTravelSpeed=0;
      const pose=walk.physics.playerPosition();
      if(activeReese)
        actor.updateControlled(pose,headingYaw,0,dt,false,true,0);
      else{
        humanoid.root.position.set(pose.x,pose.y,pose.z);
        humanoid.root.rotation.y=headingYaw;
        humanoid.updateAnimation({correctedPlanarSpeed:0,rawGrounded:true,
          intentMagnitude:0,sprintRequested:false,jumpAscending:false,dt});
      }
      setCameraAt(pose);
    }else if(machineView&&walk&&actor&&humanoid){
      // The Machine navigates a detached first-person camera. Reese's Rapier
      // capsule stays untouched and his idle pose stays grounded at the anchor.
      const player=walk.physics.playerPosition();
      if(activeReese)actor.updateControlled(player,headingYaw,0,dt,false,true,0);
      else{
        humanoid.root.position.set(player.x,player.y,player.z);
        humanoid.root.rotation.y=headingYaw;
        humanoid.updateAnimation({correctedPlanarSpeed:0,rawGrounded:true,
          intentMagnitude:0,sprintRequested:false,jumpAscending:false,dt});
      }
      physicsAccumulator=0;lastTravelSpeed=0;characterAudio.reset();
      const up=Number(active("up")||key("Space"))-
        Number(active("down")||key("ControlLeft")||key("ControlRight"));
      const motion=heading.scale(z).add(side.scale(x)).add(new Vector3(0,up,0));
      if(motion.lengthSquared()>1)motion.normalize();
      const speed=fast?25:9;
      const wanted=camera.position.add(motion.scale(speed*dt));
      const bounded=clampNorthHeightsActorXZ(wanted.x,wanted.z);
      camera.position.set(bounded.x,
        Math.min(280,Math.max(northHeightsGround(bounded.x,bounded.z)+1.4,wanted.y)),bounded.z);
      const direction=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),
        Math.cos(yaw)*Math.cos(pitch));
      camera.setTarget(camera.position.add(direction));
    }else if(mode==="fly"&&walk&&humanoid){
      const down=active("down")||key("ControlLeft")||key("ControlRight");
      const vertical=down?-1:(ascend||takingOff>0?1:0);
      const velocity=fast?18:7;
      const travel=heading.scale(z).add(side.scale(x));
      if(travel.lengthSquared()>1)travel.normalize();
      physicsAccumulator=Math.min(.1,physicsAccumulator+dt);
      let moved=0,ticks=0;
      while(physicsAccumulator>=1/60){
        const at=walk.physics.playerPosition();
        const next=clampNorthHeightsActorXZ(at.x+travel.x*velocity/60,at.z+travel.z*velocity/60);
        const target={x:next.x,z:next.z,y:Math.min(280,at.y+vertical*(fast?12:5)/60)};
        if(walk.floorResidency?.prepare(at,target)===false)break;
        const result=walk.physics.movePlayer({x:target.x-at.x,y:target.y-at.y,z:target.z-at.z});
        moved+=Math.hypot(result.movement.x,result.movement.y,result.movement.z);
        ticks++;takingOff=Math.max(0,takingOff-1/60);physicsAccumulator-=1/60;
        if(down&&result.grounded){controller.setMode("walk");break;}
      }
      lastTravelSpeed=ticks?moved*60/ticks:lastTravelSpeed;
      const p=walk.physics.playerPosition();
      headingYaw=yaw;
      humanoid.root.position.copyFromFloats(p.x,p.y,p.z);
      humanoid.root.rotation.y=headingYaw+(fast&&z<-.1?Math.PI:0);
      humanoid.updateFlightAnimation({forward:z>.1,backward:z<-.1,left:x<-.1,right:x>.1,
        ascending:vertical>0,descending:vertical<0,accelerated:fast,dt});
      setCameraAt(p);
    }else if(mode==="walk"&&walk&&actor&&humanoid){
      // Free orbit: use the same camera-relative directions for keys, stick and touch.
      const cameraFacing=firstPersonCameraActive||wantsFirstPerson()||reeseAiming;
      const forward=heading.scale(z).add(side.scale(x));
      if(cameraFacing)headingYaw=yaw;
      else if(Math.hypot(x,z)>.02)headingYaw=Math.atan2(forward.x,forward.z);
      // A fixed-step Rapier simulation, not naive camera clipping.
      const profileAt=profileStart();
      physicsAccumulator=Math.min(.1,physicsAccumulator+dt);
      let last=walk.physics.playerPosition();
      while(physicsAccumulator>=1/60){
        const result=walk.step({
          x:forward.x,z:forward.z,
          speed:fast?7.5:3.4,dt:1/60,jump:ascend,
        });
        boundActor();
        last=walk.physics.playerPosition();
        fallSpeed=-result.verticalVelocity;
        lastGrounded=result.grounded;
        lastTravelSpeed=result.speed;
        const cue=characterAudio.update({dt:1/60,grounded:result.grounded,
          verticalVelocity:result.verticalVelocity,
          surface:surfaceAt(last)});
        if(cue)vehicleAudio.playCharacterCue(cue);
        if(activeReese){
          actor.updateControlled(last,headingYaw,result.speed,1/60,
            fast,result.grounded,result.verticalVelocity);
        }else{
          humanoid.root.position.set(last.x,last.y,last.z);
          humanoid.root.rotation.y=headingYaw;
          humanoid.updateAnimation({
            correctedPlanarSpeed:result.speed,
            rawGrounded:result.grounded,
            intentMagnitude:Math.hypot(x,z),
            sprintRequested:fast,
            jumpAscending:!result.grounded&&result.verticalVelocity>.2,
            dt:1/60,
          });
        }
        physicsAccumulator-=1/60;
        if(profileAt!==null)perf?.ticks("walk",1);
      }
      // Babylon advances the visible animation once per render, even when
      // Rapier has processed several movement ticks since the previous frame.
      const avatar=activeReese?actor:humanoid;
      const foot=lastGrounded&&lastTravelSpeed>=.3&&!document.hidden
        ?avatar.sampleFootstep(characterAudio.footsteps):characterAudio.footsteps.reset();
      if(foot!==null)vehicleAudio.weather?.step(last,surfaceAt(last),fast||lastTravelSpeed>5);
      if(foot!==null)vehicleAudio.playCharacterCue({kind:"step",side:foot,
        strength:(fast||lastTravelSpeed>5)?.85:.55,
        surface:surfaceAt(last)});
      profileEnd("walk_update",profileAt);
      // Same South Ward-style bounded third-person framing for walking.
      setCameraAt(last);
    }
    if(invading&&walk){
      humanoid?.root.setEnabled(false);
      squad?.update(dt);
      if(squad&&showArmor>0&&(showArmor-=dt)<=0&&squad.game.kills<quota)
        onInvasion?.({phase:"active",kills:squad.game.kills});
    }else followPartner(dt);
    if(!machineView&&!ridingSedanId)
      vehicleAudio.updateMotion(activeReese,lastTravelSpeed,fallSpeed,mode==="fly");
    // P2: ordinary camera orbit never changes residency. The explicitly
    // detached Machine view is an active viewing location of its own; world
    // physics still follows the unchanged player and occupied vehicle.
    if(playableDrawn&&buildingGeometry?.buildingStream&&walk){
      const center=machineView?camera.position:ridingAgent()??walk.physics.playerPosition();
      horizon?.update(center,settings.buildingRange);
      buildingGeometry.buildingStream.update(center,!mobileBudget||(dragPointer===null&&pendingLookAt===null),
        buildingRadius(settings.buildingRange));
    }
    locationTick+=dt;
    if(locationTick>=.33){
      locationTick=0;updateLocation();
      onElevatorChange?.(liftFrame?.state??null);
       onBuildingLiftChange?.(genericLiftFrame?.state??null);
      const nearFinch=Boolean(dianeLevel)&&(finchSuite?.isNearFinch(!ridingSedanId&&mode==="walk"&&walk
        ?walk.physics.playerPosition():null)??false);
      if(nearFinch!==lastFinchNear){
        lastFinchNear=nearFinch;onFinchProximityChange?.(nearFinch);
      }
      if(ridingSedanId){
        const agent=ridingAgent();
        if(agent){
          const target=traffic?.targetDriveStatus003(agent.id)??"none";
          if(target==="arrived"&&!finchArrivedAnnounced){
            finchArrivedAnnounced=true;
            onFeedback?.("Arrived at Finch HQ · exit and walk to the lobby");
          }
          onVehicleChange?.(vehicleLabel(agent)+" · "+(traffic?.isManualDriving(agent.id)?"Manual":
            target==="arrived"?"Finch HQ":
            target==="enroute"?"Finch route":"Autopilot"),agent.speed);
        }
      }
      const near=!ridingSedanId&&mode==="walk"&&walk
        ?nearestBoardableVehicle(walk.physics.playerPosition(),
            [],movingCandidates(),cameraBlockers):null;
      onNearbyVehicleChange?.(!!near);
    }
    // GEN-VEH-001: all traffic generated, zero source-GLB proximity swaps.
    // OPT-02: render LOD after camera and actor have moved in this very frame,
    // avoiding one-frame stale full-detail promotion during rapid flight descent.
    if(traffic&&traffic3D){
      const profileAt=profileStart();
      scene.updateTransformMatrix();
      // Residency follows the actual player or occupied Sedan, never the
      // detached/orbit camera. Camera projection remains a secondary LOD gate.
      const occupiedAgent=ridingAgent();
      const playerPosition=occupiedAgent
        ?{x:occupiedAgent.x,z:occupiedAgent.z}
        :walk?walk.physics.playerPosition():null;
      pinnedTrafficAgents.clear();
      if(ridingSedanId)pinnedTrafficAgents.add(ridingSedanId);
      if(dianeLevel&&(dianeLevel.stage==="follow"||dianeLevel.stage==="observe"))
        pinnedTrafficAgents.add(dianeLevel.carId);
      const views=traffic3D.update(traffic.snapshot(),new Set(),camera,
        playerPosition?{x:playerPosition.x,z:playerPosition.z}:undefined,
        pinnedTrafficAgents,machineView?undefined:horizon?.radius);
      visibleAuthenticCars=trafficVisualsEnabled?views.sourceGLBs:0;
      visibleTrafficCars=trafficVisualsEnabled?views.vehicles3D:0;
      trafficRenderStats={resident:views.resident,culled:views.culled,
        full:views.full,medium:views.medium,distant:views.distant,
        renderMs:views.renderMs};
      profileEnd("traffic_view",profileAt);
    }
    // NH-012 Stage 2: visual residency follows the controlled actor, never camera orbit.
    if(pedestrians&&pedestrianCharacters){
      const profileAt=profileStart();
      const controlledVehicle=ridingAgent();
      const residencyPlayer=controlledVehicle
        ?sedanRoadPosition(controlledVehicle)
        :(walk?walk.physics.playerPosition():null);
      pedestrianCharacters.update(pedestrians,residencyPlayer);
      profileEnd("pedestrian_view",profileAt);
    }
    if(dianeLevel&&dianeLabel){
      dianeLabel.update(dianeLevel.npcPosition,
        walk&&!ridingSedanId?walk.physics.playerPosition():null,
        northHeightsGround,dianeLevel.stage,dianeLevel.target.state!=="inside");
    }
    if(dianeLevel&&dianeCarMarker){
      const playerPose=ridingAgent()??(walk&&!ridingSedanId?walk.physics.playerPosition():null);
      dianeCarMarker.update(dianeLevel.carPosition,playerPose,northHeightsGround,
        dianeLevel.stage==="follow"||dianeLevel.stage==="observe");
    }
    // Culling only; no per-frame GLB imports, meshes or physical actors.
    const vegetationAt=profileStart();
    // Local streetlight residency must not churn during a stationary camera
    // orbit. Only detached Machine flight uses its own viewing location.
    const treePassenger=ridingAgent();
    const treePlayer=treePassenger?sedanRoadPosition(treePassenger):null;
    const lampCenter=machineView?camera.position:treePlayer??(walk?walk.physics.playerPosition():camera.position);
    lampHandle?.update(new Vector3(lampCenter.x,lampCenter.y,lampCenter.z),dt);
    // Tree residency follows the authoritative player, not the orbit camera.
    if(machineView){
      treeHandle?.update(camera.position,dt);
    }else if(treePlayer){
      treeHandle?.update(new Vector3(treePlayer.x,treePlayer.y,treePlayer.z),dt);
    }else{
      const treeCenter=mode==="walk"&&walk?walk.physics.playerPosition():camera.position;
      treeHandle?.update(new Vector3(treeCenter.x,treeCenter.y,treeCenter.z),dt);
    }
    profileEnd("vegetation",vegetationAt);
    // 20Hz sound telemetry, gated behind the actual unlocked AudioContext.
    // Query NH012's authoritative positions; never infer engine load from
    // Babylon wheel animation or spawn another car for positional audio.
    if(buildingGeometry&&vehicleAudio.district&&(districtTimer-=dt)<=0){
      districtTimer=.25;
      const ear=machineView||mode==="fly"?camera.position:ridingAgent()??walk?.physics.playerPosition()??camera.position;
      const height="y" in ear&&typeof ear.y==="number"?ear.y-northHeightsGround(ear.x,ear.z):0;
      vehicleAudio.district.update(districtMix(buildingGeometry,ear,height,atmosphere.status.minuteOfDay/60,!!interiorId,weatherBlend(atmosphere.render)));
    }
    if(traffic&&vehicleAudio.isUnlocked){
      audioAccumulator=Math.min(.15,audioAccumulator+dt);
      if(audioAccumulator>=.05){
        const soundDt=audioAccumulator;audioAccumulator=0;
        const forward=camera.getForwardRay().direction;
        vehicleAudio.sync(traffic.agents.map(agent=>{
          const isPlayer=agent.id===ridingSedanId;
          const half=isPlayer?(fleetVehicle(agent.modelId)?.wheelbase??trafficWheelbase)/2:0;
          const dx=half?Math.sin(agent.heading)*half:0,dz=half?Math.cos(agent.heading)*half:0;
          return {id:agent.id,x:agent.x,modelId:agent.modelId,
            parked:traffic!.isStage6FreeParked(agent.id),
            front:isPlayer?axleSurface(agent.x+dx,agent.z+dz):"asphalt",
            rear:isPlayer?axleSurface(agent.x-dx,agent.z-dz):"asphalt",
            y:northHeightsGround(agent.x,agent.z),z:agent.z,
            heading:agent.heading,
            signedSpeedMps:isPlayer&&traffic!.isManualDriving(agent.id)
              ?traffic!.manualSignedSpeed(agent.id):agent.speed,
            throttle:isPlayer?passengerThrottle:0,
            braking:isPlayer&&passengerBrake?1:0,
            isPlayer};
        }),{
          x:camera.position.x,y:camera.position.y,z:camera.position.z,
          forwardX:forward.x,forwardY:forward.y,forwardZ:forward.z,
        },soundDt);
      }
    }
    if(++frames%40===0){
      statistics("FPS "+Math.round(engine.getFps())+" · MODE "+mode.toUpperCase()+
        " · TRAFFIC "+(traffic?.population??0)+" NATIVE "+visibleTrafficCars+
        " RESIDENT "+trafficRenderStats.resident+" CULLED "+trafficRenderStats.culled+
        " LOD "+trafficRenderStats.full+"/"+trafficRenderStats.medium+"/"+trafficRenderStats.distant+
        " RENDER "+trafficRenderStats.renderMs.toFixed(2)+"ms"+
        " MOVING GLB "+visibleAuthenticCars+" DOTS 0 SIM "+(traffic?.tick??0)+
        " · PED "+(pedestrians?.population??0)+" LOGICAL · JOURNEYS "+(pedestrians?.completed??0)+" · ROUTE FAIL "+(pedestrians?.routeFailures??0)+
        " · REROUTES "+(pedestrians?.reroutes??0)+" · STRANDED "+(pedestrians?.stranded??0)+
        " · PARK "+(pedestrians?.parkVisits??0)+" · CROSS "+(pedestrians?.crossingsTraversed??0)+
        " · NPC "+(pedestrianCharacters?.active??0)+" ACTIVE / "+(pedestrianCharacters?.pooled??0)+" POOLED / "+(pedestrianCharacters?.loadedAppearances??0)+" OPTIMIZED GLBs"+
        " · NPC PENDING "+(pedestrianCharacters?.pendingAppearances??0)+
        " FAILED "+(pedestrianCharacters?.failedAppearances??0)+
        " · NPC EVICTED "+(pedestrianCharacters?.evictedAppearances??0)+
        " · NPC ASSIGN ms "+(pedestrianCharacters?.lastUpdateMs??0).toFixed(2)+
        (pedestrianLoadError?" · NPC LOAD ERROR "+pedestrianLoadError:"")+
        " · AUDIO-021 "+vehicleAudio.statistics.active+"/"+vehicleAudio.statistics.budget+
        " "+vehicleAudio.statistics.context+" · GEN-VEH-009 62 SOURCE SEDANS · "+
        (ridingSedanId?" RIDING "+ridingSedanId+" "+(
          traffic?.isManualDriving(ridingSedanId)
            ?"MANUAL V "+traffic.manualSignedSpeed(ridingSedanId).toFixed(2)
            :"AUTOPILOT")+" · ":"")+
        (mode==="walk"?"GROUNDED "+lastGrounded+" · SPEED "+lastTravelSpeed.toFixed(1)+" m/s · ":"")+
        "CAM "+camera.position.x.toFixed(1)+", "+camera.position.y.toFixed(1)+", "+camera.position.z.toFixed(1));
    }
  });
  engine.runRenderLoop(() => {
    if(closed||paused||document.hidden||(mobileBudget&&!bootReady)){perf?.pause();renderPacer.reset();adaptive?.resetTiming();return;}
    // Poll, never block, and keep input available while the GPU finishes.
    if(playableDrawn&&gpuGate&&!gpuGate.canRender())return;
    const now=performance.now();
    const dt=renderPacer.next(now,northHeightsFrameLimit006(settings.fps));
    if(dt===null)return;
    if(scalePending){applyBudgetScale();scalePending=false;}
    renderDt=dt;
    const wasPlayable=playableDrawn;
    scene.render();
    const finished=performance.now();
    if(playableDrawn)gpuGate?.submitted();
    if(wasPlayable){
      history.frame(finished);
      if(adaptive?.observe(finished))scalePending=true;
      diagnostics?.onRenderedFrame?.(finished,pendingLookAt===null?null:Math.max(0,finished-pendingLookAt));
      if(perf&&perfInstrumentation)
        perf.record(now,finished-now,Math.abs(ridingAgent()?.speed??lastTravelSpeed)>.05);
    }else perf?.pause();
    pendingLookAt=null;
  });
  const toggleVehicle=()=>{
    if(!walk||!actor||!humanoid||machineView)return;
    if(ridingSedanId){
      const agent=ridingAgent();
      if(!agent||!trafficSedanCanExit(agent.speed)){
        onFeedback?.("Wait until the vehicle stops before exiting");return;
      }
      const footprints=walk.physics.vehicleNoStepFootprintsNear(
        {x:agent.x,y:sedanRoadPosition(agent).y,z:agent.z},7);
      let exit:{x:number;y:number;z:number}|null=null;
      for(const candidate of sedanExitCandidates(agent,agent.width,agent.length)){
        if(overlapsAnotherTrafficSedan(candidate,agent.id,traffic?.agents??[]))continue;
        if(insideBuildingFootprint(candidate,footprints))continue;
        const origin={x:candidate.x,y:northHeightsGround(candidate.x,candidate.z)+2.8,z:candidate.z};
        if(walk.floorResidency?.prepare(origin,{...origin,y:origin.y-3.5})===false)continue;
        const support=walk.physics.probeGround(origin,3.5);
        if(!support||support.normal.y<.65)continue;
        const p={x:candidate.x,y:support.y+.94,z:candidate.z};
        if(walk.floorResidency?.prepare(p)===false||!walk.physics.isPlayerPositionClear(p))continue;
        exit=p;break;
      }
      if(!exit){onFeedback?.("No safe exit beside this vehicle");return;}
      // Restore the one accepted player capsule at the current Sedan's stop.
      walk.physics.setPlayerPosition(exit);
      walk.physics.setPlayerCollisionEnabled(true);
      if(traffic?.isManualDriving(ridingSedanId)){
        if(!traffic.endManualDriving())traffic.parkManualOffRoad(ridingSedanId);
      }
      traffic?.clearDriverTurn(ridingSedanId);
      traffic?.clearTargetDrive003(ridingSedanId);
      finchArrivedAnnounced=false;
      ridingSedanId=null;
      mode="walk";
      headingYaw=yaw;
      setActiveCharacter(activeReese);
      vehicleAudio.vehicleMotion(false,agent.modelId);
      vehicleAudio.playCharacterCue({kind:"step",surface:surfaceAt(exit),strength:.62,side:1});
      clearKeys();physicsAccumulator=0;
      onModeChange?.("walk");
      onVehicleChange?.(null,0);
      updateLocation(true);
      onFeedback?.("Exited vehicle · walk to Finch HQ lobby");
      return;
    }
    if(mode!=="walk"){onFeedback?.("Land before entering a vehicle");return;}
    const player=walk.physics.playerPosition();
    const near=nearestBoardableVehicle(player,[],movingCandidates(),cameraBlockers);
    if(!near){onFeedback?.("Approach a nearby vehicle to enter");return;}
    if(near.kind==="traffic-sedan"){
      if(near.id===dianeLevel?.carId){
        onFeedback?.("Diane's car · enter another vehicle to follow her");return;
      }
      const agent=traffic?.agents.find(a=>a.id===near.id);
      if(!agent)return;
      traffic?.clearDriverTurn();
      ridingSedanId=agent.id;
      rideLastHeading=agent.heading;
      yaw=agent.heading;
      mode="walk";
      walk.physics.setPlayerCollisionEnabled(false);
      actor.setDrivingHidden(activeReese);
      humanoid.root.setEnabled(activeReese);
      vehicleAudio.quietMotion();vehicleAudio.vehicleMotion(true,agent.modelId);
      clearKeys();physicsAccumulator=0;
      onModeChange?.("walk");
      onVehicleChange?.(vehicleLabel(agent)+" · Autopilot",agent.speed);
      onNearbyVehicleChange?.(false);
      updateLocation(true);
      onFeedback?.("Vehicle autopilot · ride along · exit when stopped");
      return;
    }
  };
  const controller: NorthHeightsInspection = {
    greetPedestrian(){
      const player=streetPlayer();
      if(!player)return;
      const a=streetTarget(streetPeople(),player,streetClear);
      if(!a)return;
      vehicleAudio.unlockFromGesture();
      reactions.greet(a,player);
      showGreeting(false);
    },
    getTrafficPopulation:()=>({vehicles:traffic?.population??0,pedestrians:pedestrians?.population??0}),
    getRenderBudgetMetrics:()=>({
      "game.distantCars":trafficRenderStats.distant,"game.detailedCars":trafficRenderStats.full,
      "game.mobileBudget":mobileBudget?1:0,"game.fleetBatches":diagnostics?.fleetDrawBatches!==false?1:0,
      "game.gpuGate":gpuGate?.enabled?1:0,"game.gpuSkippedRefreshes":gpuGate?.skipped??0,
      "game.fxaa":smoothing?1:0,"game.adaptiveScale":adaptive?1:0,"game.renderScale":engine.getHardwareScalingLevel(),
      "game.renderWidth":engine.getRenderWidth(),"game.renderHeight":engine.getRenderHeight(),
      "game.fpsCap":Number.isFinite(northHeightsFrameLimit006(settings.fps))?northHeightsFrameLimit006(settings.fps):null,
      "game.activeIndices":scene.getActiveIndices(),"game.activeMeshes":scene.getActiveMeshes().length,
      "game.renderTargets":scene.customRenderTargets.length,
      "game.transmissionPass":(scene as Scene&{_transmissionHelper?:unknown})._transmissionHelper?1:0,
    }),
    stopPerformanceSampling:()=>{if(walk){walk.physics.observeStep=undefined;walk.physics.observePlayerQuery=undefined;}perfInstrumentation?.dispose();perfInstrumentation=null;},
    getPerformanceSample:()=>{
      if(!perf||!perfInstrumentation||!playableDrawn||paused||document.hidden)return null;
      const sample=perf.take();if(!sample)return null;
      const at=performance.now();
      const heap=(performance as Performance&{memory?:{usedJSHeapSize:number}}).memory?.usedJSHeapSize;
      const fpsCap=northHeightsFrameLimit006(settings.fps);
      const metrics:RuntimeMetrics={...sample,draw_calls:perfInstrumentation.drawCallsCounter.current,
       active_meshes:scene.getActiveMeshes().length,active_indices:scene.getActiveIndices(),
       scene_meshes:scene.meshes.length,materials:scene.materials.length,textures:scene.textures.length,
       rigid_bodies:walk?.physics.world.bodies.len()??null,colliders:walk?.physics.world.colliders.len()??null,
       traffic_population:traffic?.population??0,traffic_visible:visibleTrafficCars,
       traffic_render_candidates:trafficRenderStats.full+trafficRenderStats.medium+trafficRenderStats.distant,
       pedestrian_population:pedestrians?.population??0,heap_used_bytes:heap??null,
       render_width:engine.getRenderWidth(),render_height:engine.getRenderHeight(),
       render_scale:engine.getHardwareScalingLevel(),fps_cap:Number.isFinite(fpsCap)?fpsCap:null,
       quality:["Low","Medium","High","Ultra"].includes(settings.quality)?settings.quality:"unknown",shadows:settings.shadows};
      if(diagnostics?.detailed){
       const counts=walk?.staticCollisionCounts,weather=atmosphere.status;
       const buildingStats=buildingGeometry?.buildingStream?.stats;
       const residency=walk?.floorResidency?.stats,plan=walk?.upperFloorPlan;
       const known=counts&&walk?walk.surfaceCount+counts.exterior+counts.ground+counts.shaft+counts.upper_floor+counts.roof:null;
       Object.assign(metrics,{surface_colliders:walk?.surfaceCount??null,exterior_colliders:counts?.exterior??null,
        ground_colliders:counts?.ground??null,shaft_colliders:counts?.shaft??null,
        upper_floor_colliders:counts?.upper_floor??null,roof_colliders:counts?.roof??null,
        planned_upper_floor_colliders:plan?.colliders??null,
        resident_floor_groups:residency?.residentGroups??plan?.groups??null,
        pinned_floor_groups:residency?.pinnedGroups??0,
        floor_group_allocations:residency?.allocations??plan?.groups??null,
        floor_group_releases:residency?.releases??0,
        floor_topology_commits:residency?.commits??0,
        other_colliders:known!==null&&walk?Math.max(0,walk.physics.world.colliders.len()-known):null,
        vehicle_hulls:solidVehicleHandles.size,pedestrian_active:pedestrianCharacters?.active??0,
        pedestrian_pooled:pedestrianCharacters?.pooled??0,pedestrian_skeletons:pedestrianCharacters?.skeletons??0,
        pedestrian_loaded:pedestrianCharacters?.loadedAppearances??0,pedestrian_pending:pedestrianCharacters?.pendingAppearances??0,
        building_detail_indices:buildingStats?.detailIndices??buildingGeometry?.buildingDetailIndices??null,
        building_skyline_indices:buildingStats?.skylineIndices??0,
        building_detail_blocks:buildingStats?.detailBlocks??buildingGeometry?.blocks??null,
        building_resident_blocks:buildingStats?.residentBlocks??buildingGeometry?.blocks??null,
        building_prepared_blocks:buildingStats?.preparedBlocks??0,
        building_block_builds:buildingStats?.builds??0,building_block_releases:buildingStats?.releases??0,
        world_seed:weather.worldSeed,weather_day:weather.dayIndex,weather_minute:weather.minuteOfDay,
        weather_coverage:weather.coverage,weather_condition:weather.condition,
        actor_mode:machineView?"machine":ridingSedanId?"vehicle":mode,layout_seed:503021,traffic_seed:120125});
      }
      metrics["observer_cpu_ms"]=Number(metrics["observer_cpu_ms"]??0)+performance.now()-at;
      return metrics;
    },
    press(control,down){
      if(paused||uiBlocked)return;
      if(down){vehicleAudio.unlockFromGesture();held.add(control);}
      else held.delete(control);
    },
    move(x,y){
      if(paused||uiBlocked)return;
      if(Math.abs(x)+Math.abs(y)>.1)vehicleAudio.unlockFromGesture();
      const nextX=Math.max(-1,Math.min(1,x));
      const nextY=Math.max(-1,Math.min(1,y));
      // Stage 6: continuous x-axis controls heading every fixed simulation tick.
      analog={x:nextX,y:nextY};
    },
    setUiBlocked(blocked){uiBlocked=blocked;if(blocked)clearKeys();},
    action(action,pressed){
      if(action==="combat"&&!pressed){actor?.setCombatHeld(false);return;}
      if(paused||uiBlocked)return;
      if(pressed)vehicleAudio.unlockFromGesture();
      if(pressed&&action==="vehicle"&&!machineView){
        toggleVehicle();return;
      }
      if(action==="fly"){
        if(pressed&&!settings.enableCharacter)controller.setMode(mode==="fly"?"walk":"fly");
        return;
      }
      if(!settings.enableCharacter&&(action==="crouch"||action==="combat"))return;
      if(action==="crouch"){
        if(!machineView&&!ridingSedanId&&!liftFrame?.traveling&&!genericLiftFrame?.traveling)
          actor?.setLowCrouch(pressed);
        return;
      }
      if(action==="combat"){
        if(machineView||ridingSedanId||liftFrame?.traveling||genericLiftFrame?.traveling){
          actor?.setCombatHeld(false);return;
        }
        const kind=actor?.setCombatHeld(true);
        if(kind==="punch"){vehicleAudio.playPunch();punchDelay=.2;}
        return;
      }
      const control=northHeightsActionControl007(action);
      if(control){controller.press(control,pressed);return;}
      if(action==="descend"&&!machineView)return;
      if(pressed)onFeedback?.(northHeightsUnavailableAction007(action));
    },
    applySettings(next){
      const graphicsChanged=next.quality!==settings.quality||next.renderClarity!==settings.renderClarity||
        next.renderScalePercent!==settings.renderScalePercent||next.shadows!==settings.shadows;
      const characterChanged=settings.enableCharacter!==next.enableCharacter;
      settings=next;
      vehicleAudio.setSettings(next);
      if(characterChanged&&invading)endInvasion();
      if(characterChanged)setActiveCharacter(next.enableCharacter);
      if(graphicsChanged)applyGraphics();
    },
    setPaused(value){
      paused=value;if(value){perf?.pause();history.pause();diagnostics?.onRenderPause?.();}
      characterAudio.reset();
      vehicleAudio.setPaused(value);
      if(value){
        reeseAiming=false;
        actor?.setAiming(false);
        actor?.clearCombatFX();
        actor?.setFirstPersonPresentation(camera,false);
        if(walk&&!ridingSedanId&&!machineView)setCameraAt(walk.physics.playerPosition());
      }
      if(value){clearKeys();trafficAccumulator=0;}
      else {renderPacer.reset();trafficAccumulator=0;}
    },
    reset() {
      endInvasion();
      reeseAiming=false;actor?.setAiming(false);
      machineView=false;onMachineModeChange?.(false);
      if(ridingSedanId){
        if(traffic?.isManualDriving(ridingSedanId)){
          if(!traffic.endManualDriving())traffic.parkManualOffRoad(ridingSedanId);
        }
        traffic?.clearDriverTurn(ridingSedanId);
        traffic?.clearTargetDrive003(ridingSedanId);
        finchArrivedAnnounced=false;
        ridingSedanId=null;
        walk?.physics.setPlayerCollisionEnabled(true);
        onVehicleChange?.(null,0);
        setActiveCharacter(settings.enableCharacter);
      }
      mode="walk";onModeChange?.("walk");vehicleAudio.quietMotion();
      walk?.reset(footSpawn.x,footSpawn.z);
      yaw=initialYaw;pitch=initialPitch;headingYaw=Math.PI;
      setActiveCharacter(settings.enableCharacter,true);
      updateLocation(true);
      physicsAccumulator=0;clearKeys();
    },
    toggleSedanAutopilot,
    playMapCue(kind){vehicleAudio.playMapCue(kind);},
    toggleMachineCamera(){
      if(paused||mode==="fly"||!walk||!actor||!humanoid||ridingSedanId)return machineView;
      vehicleAudio.quietMotion();
      if(!machineView&&(liftFrame?.traveling||genericLiftFrame?.traveling))return false;
      machineView=!machineView;
      if(machineView){
        savedOrbit={yaw,pitch};
        actor.setFirstPersonPresentation(camera,false);
      }else{
        yaw=savedOrbit.yaw;pitch=savedOrbit.pitch;
        setCameraAt(walk.physics.playerPosition());
      }
      clearKeys();physicsAccumulator=0;characterAudio.reset();
      onMachineModeChange?.(machineView);
      return machineView;
    },
    moveMachineCameraTo(x,z){
      if(!machineView||!Number.isFinite(x)||!Number.isFinite(z))return false;
      const limited=clampNorthHeightsActorXZ(x,z);
      camera.position.set(limited.x,northHeightsGround(limited.x,limited.z)+11,limited.z);
      const direction=new Vector3(Math.sin(yaw)*Math.cos(pitch),-Math.sin(pitch),
        Math.cos(yaw)*Math.cos(pitch));
      camera.setTarget(camera.position.add(direction));
      return true;
    },
    driveToFinchHQ,
    startDianeMission(){return dianeLevel?.assign()??false;},
    reportDianeMission(){return dianeLevel?.report()??false;},
    setReeseHandItem(item){actor?.setHandItem(item);},
    invasion(start){
      endInvasion();
      if(!start)return true;
      if(!actor||!walk||!humanoid||!activeReese||ridingSedanId||mode!=="walk"||machineView||interiorId)return false;
      const physics=walk.physics;
      const pos=physics.playerPosition();
      const x=Math.max(-256,Math.min(256,Math.round(pos.x/64)*64));
      const z=Math.max(-256,Math.min(256,Math.round(pos.z/64)*64));
      for(const [dx,dz] of [[0,0],[3,3],[-3,-3],[4,-4]] as const){
        const at={x:x+dx,y:northHeightsGround(x+dx,z+dz)+1.05,z:z+dz};
        if(physics.isPlayerPositionClear(at)){walk.reset(at.x,at.z);break;}
      }
      setCameraAt(physics.playerPosition());
      actor.setWeapon("m4a1");
      const token=generation;
      invading=true;
      onInvasion?.({phase:"loading",kills:0});
      void loadSquad(scene,humanoid.clips,{
        ground:northHeightsGround,
        clear:p=>physics.isPlayerPositionClear(p),
        visible:(a,b)=>{
          const delta=new Vector3(b.x-a.x,b.y-a.y,b.z-a.z);
          const length=delta.length();
          return length<.1||(physics.soundContact(a,delta.normalize())?.distance??100)>=length-.15;
        }
      },()=>{
        const car=ridingAgent();
        if(!car)return physics.playerPosition();
        const p=sedanRoadPosition(car);
        return {...p,y:p.y+1};
      },(gun,d)=>vehicleAudio.hostile(gun,d),()=>token!==generation)
        .then(result=>{
          if(token!==generation){result?.dispose();return;}
          squad=result;
          onInvasion?.({phase:"active",kills:0});
        }).catch(e=>{
          if(token!==generation)return;
          console.error("UAL invasion",e);
          endInvasion();onInvasion?.({phase:"error",kills:0});
        });
      return true;
    },
    setReeseWeapon(id){vehicleAudio.unlockFromGesture();actor?.setWeapon(id);},
    setReeseAiming(active){
      const wasAiming=reeseAiming;
      reeseAiming=settings.enableCharacter&&Boolean(active)&&Boolean(actor?.handItem==="gun")&&
        mode==="walk"&&!ridingSedanId&&!machineView&&!paused;
      actor?.setAiming(reeseAiming);
      if(wasAiming&&!reeseAiming&&!firstPersonCameraActive)headingYaw=yaw;
      if(!firstPersonCameraActive&&reeseAiming)headingYaw=yaw;
    },
    setFinchTalking(active){finchSuite?.setTalking(active);},
    travelFinchElevator(floor){
      if(!finchLobby?.requestTravel(floor)){
        onFeedback?.("Step inside Finch HQ elevator before traveling");return false;
      }
      onFeedback?.("Elevator traveling through the glass shaft");
      clearKeys();physicsAccumulator=0;return true;
    },
    travelBuildingFloor019(buildingId,floor){
      if(!buildingLifts?.requestFloor(buildingId,floor)){
        onFeedback?.("Enter the glass lift before selecting a floor");return false;
      }
      onFeedback?.("Lift traveling to floor "+floor);
      clearKeys();physicsAccumulator=0;return true;
    },
    setTime(time) { lampTime=time;sky.setTime(time);clouds.setTime(time);lampHandle?.setTime(time); },
    setAtmosphereClock(minuteOfDay,dayIndex,speed){
      atmosphere.syncClock(minuteOfDay,dayIndex,speed);
      sky.setMinuteOfDay(minuteOfDay);
      const hour=Math.floor(minuteOfDay/60);
      const time:NorthHeightsTime=hour>=6&&hour<17?"day":hour>=17&&hour<20?"dusk":"night";
      if(lampTime!==time){controller.setTime(time);}
    },
    getAtmosphereStatus(){return atmosphere.status;},
    captureAtmosphere(){return atmosphere.capture();},
    restoreAtmosphere(snapshot){
      const restored=atmosphere.restore(snapshot);
      if(restored){
       const data=atmosphere.status;
       sky.setMinuteOfDay(data.minuteOfDay);
       const h=Math.floor(data.minuteOfDay/60);
       controller.setTime(h>=6&&h<17?"day":h>=17&&h<20?"dusk":"night");
      }
      return restored;
    },
    setAtmosphereWeatherMode(mode){atmosphere.setWeatherMode(mode);},
    setAtmosphereCondition(condition){atmosphere.setCondition(condition);},
    setAtmosphereCloudChoice(choice){atmosphere.setCloudChoice(choice);},
    setAtmosphereFrozen(frozen){atmosphere.setFrozen(frozen);},
    setMode(next){
      if(!walk||!actor||!humanoid||paused||machineView||ridingSedanId||
        activeReese||liftFrame?.cameraCabin||genericLiftFrame?.cameraCabin)return false;
      if(next===mode)return true;
      if(!walk.transfer(walk.physics.playerPosition()))return false;
      takingOff=next==="fly"?.34:0;
      fallSpeed=0;lastGrounded=false;lastTravelSpeed=0;
      characterAudio.reset();
      vehicleAudio.updateMotion(false,0,0,next==="fly");
      mode=next;clearKeys();physicsAccumulator=0;
      // Preserve the capsule position and third-person orbit on mode changes.
      onModeChange?.(next);
      return true;
    },
    dispose() {
      if (closed) return;
      closed = true;
      endInvasion();
      history.dispose();
      engine.stopRenderLoop();gpuGate?.reset();smoothing?.dispose(camera);smoothing=null;
      canvas.removeEventListener("pointerdown", pointerDown);
      canvas.removeEventListener("pointermove", pointerMove);
      canvas.removeEventListener("pointerup", pointerUp);
      canvas.removeEventListener("pointercancel", pointerUp);
      canvas.removeEventListener("lostpointercapture", pointerUp);
      window.removeEventListener("keydown", keyDown);
      window.removeEventListener("keyup", keyUp);
      window.removeEventListener("blur", clearKeys);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange",soundVisibility);
      vehicleAudio.dispose();
      if(ridingSedanId&&traffic?.isManualDriving(ridingSedanId)){
        if(!traffic.endManualDriving())traffic.parkManualOffRoad(ridingSedanId);
      }
      finchSuite?.dispose();finchSuite=null;
      finchLobby?.dispose();finchLobby=null;
      buildingLifts?.dispose();buildingLifts=null;genericLiftFrame=null;
      liftFrame=null;
      if(liftCollisionDisabled)walk?.physics.setPlayerCollisionEnabled(true);
      liftCollisionDisabled=false;
      pedestrianCharacters?.dispose();pedestrianCharacters=null;
      dianeLabel?.dispose();dianeLabel=null;
      dianeCarMarker?.dispose();dianeCarMarker=null;dianeLevel=null;
      pedestrians=null;
      traffic3D?.dispose();traffic3D=null;
      for(const hull of solidVehicleHandles.values())hull.dispose();
      solidVehicleHandles.clear();
      traffic=null;syncBlockTraffic=null;
      lampHandle?.dispose();lampHandle=null;
      treeHandle?.dispose();
      buildingGeometry?.buildingStream?.dispose();buildingGeometry=null;
      actor?.dispose();
      humanoid?.disposeDriverContact();
      humanoid?.root.dispose(false,true);
      walk?.dispose();
      perfInstrumentation?.dispose();
      precipitation.dispose();clouds.dispose();sky.dispose(); scene.dispose(); engine.dispose();
    },
  };
  const started = performance.now();
  try {
    status("Generating North Heights · native roads, towers, terraces and facades");
    const world = buildNorthHeightsReconstruction(scene,mobile,diagnostics?.streamBuildings?footSpawn:undefined);
    buildingGeometry=world;
    onMapBuildings?.(world.lotSpecs.map(l=>({
      id:l.id,x:l.position.x,z:l.position.z,
      width:l.overrides?.width??12,depth:l.overrides?.depth??12,
      floors:l.overrides?.floors??1,kind:l.archetype,
    })));
    cameraBlockers=northHeightsBuildingCollision005(world.lotSpecs).map(box=>({
      x:box.position.x,y:box.position.y,z:box.position.z,
      halfX:box.halfExtents.x,halfY:box.halfExtents.y,halfZ:box.halfExtents.z,
    }));
    if (closed) return controller;
    status("North Heights roads joined · loading original owner-committed tree GLB");
    let treeCount=0, treeInstances=0, treeError="";
    try {
      const realized=await placeNorthHeightsTrees004(scene,world.treeLocations,mobile,horizon?.instanceRadius);
      if(closed){ realized.dispose(); return controller; }
      treeHandle=realized;
      treeCount=realized.trees;
      treeInstances=realized.meshInstances;
      console.info("[NH-REBUILD-004] user tree GLB instancing",{
        trees:treeCount,meshesPerTree:realized.sourceMeshes,
        meshInstances:treeInstances,generatedCanopyMeshes:0,
      });
    } catch(cause){
      treeError=cause instanceof Error?cause.message:String(cause);
      console.error("[NH-REBUILD-004] Tree GLB failed to load",cause);
    }
    status("Building Rapier terrain, pavement and "+world.count+" blocking building colliders");
    walk=await createNorthHeightsWalk005(scene,world.lotSpecs,footSpawn,{
      residentUpperFloors:diagnostics?.residentUpperFloors===true,
      onResidencyError:()=>onFeedback?.("Upper-floor collision unavailable; movement held for safety"),
    });
    if(closed){walk.dispose();walk=null;return controller;}
    const prepareLift=walk.floorResidency?(id:string,from:number,to:number)=>
      walk?.floorResidency?.pinLift(id,from,to)??false:undefined;
    finchLobby=createFinchLobby004(scene,world.lotSpecs,northHeightsGround,walk.physics,prepareLift);
    finchSuite=createFinchSuite005(scene,world.lotSpecs,northHeightsGround,walk.physics);
    buildingLifts=createNorthHeightsBuildingLifts019(
      scene,world.lotSpecs,northHeightsGround,walk.physics,prepareLift);
    console.info("[NH-LIFT-019] generic lift shafts",buildingLifts.count);
    let vehicleObstacles:ReturnType<typeof createNorthHeightsSolidField017>|undefined;
    if(trafficFeatures.vehicles){
      // Ambient play uses block-local agents only. Preserve the disabled
      // authored Diane mission's legacy population contract if explicitly
      // enabled together with pedestrians in a future district configuration.
      traffic=trafficFeatures.dianeMission
        ?new NH012TrafficSimulator(62,120125)
        :new NH012TrafficSimulator(0,120125,undefined,true);
      // NH-SOLID-017: the same hull for every accepted source Sedan, regardless
      // of original fleet tags, proximity, camera LOD or driver ownership.
      const measuredSedanHull=sedanNativeContactHull007();
      const solidWidth=Math.max(...measuredSedanHull.map(p=>p.x))-Math.min(...measuredSedanHull.map(p=>p.x));
      const solidLength=Math.max(...measuredSedanHull.map(p=>p.z))-Math.min(...measuredSedanHull.map(p=>p.z));
      const solidField=createNorthHeightsSolidField017({
        sedanHull:measuredSedanHull,useVehicleDimensions:traffic.blockLocal,
        buildings:world.lotSpecs,trees:treeHandle?world.treeLocations:[],
        lamps:planNorthHeightsStreetLamps012(world.treeLocations),
        cars:()=>traffic?.agents??[],
        people:()=>pedestrians?.agents.filter(a=>!pedestrians?.blockLocal||
          pedestrianCharacters?.isPresented(a.id))??[],
        player:()=>!ridingSedanId&&mode==="walk"&&walk?walk.physics.playerPosition():null,
      });
      traffic.configureStage6FreeDriving((pose,length,width,id)=>
        solidField.isCarClear(pose,length,width,id));
      traffic.configureSolidTraffic((agent,pose)=>
        solidField.isCarClear(pose,agent.length,agent.width,agent.id));
      traffic.configureContactImpulses((agent,pose)=>
        solidField.carImpactAt(pose,agent.id));
      traffic.onImpact=(car,other,speed)=>{
        const player=car.id===ridingSedanId||other?.id===ridingSedanId;
        if(!player&&(car.x-camera.position.x)**2+(car.z-camera.position.z)**2>62**2)return;
        if(speed>6&&pedestrians?.blockLocal)reactions.danger(pedestrians,streetPeople(),car,undefined,10);
        vehicleAudio.playCrash(car.x,northHeightsGround(car.x,car.z),car.z,speed,player);
      };
      const registerTrafficHulls=()=>{
        if(!traffic||!walk)return;
        const live=new Set(traffic.agents.map(a=>a.id));
        for(const [id,hull] of solidVehicleHandles){
          if(!live.has(id)){hull.dispose();solidVehicleHandles.delete(id);}
        }
        for(const agent of traffic.agents){
          if(solidVehicleHandles.has(agent.id))continue;
          const p=sedanRoadPosition(agent);
          solidVehicleHandles.set(agent.id,walk.physics.addSolidTrafficVehicle(
            {...p,heading:agent.heading},agent.length,agent.width,fleetVehicle(agent.modelId)?.height));
        }
      };
      if(traffic.blockLocal){
        syncBlockTraffic=()=>{
          if(!traffic||!walk)return;
          const player=ridingAgent()??walk.physics.playerPosition();
          traffic.updateBlockTraffic(player,ridingSedanId);
          registerTrafficHulls();
        };
        syncBlockTraffic();
      }else{
        // Authored mission compatibility only; not used by ambient play.
        assignNH013SedanPilot(traffic,8);
        assignNH013HatchbackPilot(traffic,12);
        assignNH014TaxiPilot(traffic,NH014_TAXI_COUNT);
        assignNH015KangoPilot(traffic,NH015_KANGO_COUNT);
        for(let i=0;i<traffic.agents.length;i++)
          traffic.agents[i]={...traffic.agents[i]!,length:solidLength,width:solidWidth};
        registerTrafficHulls();
      }
      walk.physics.commitSolidTrafficPositions();
      console.info("[NH-SOLID-017] solid fleet created",{
        hulls:solidVehicleHandles.size,staticContacts:solidField.staticCount,
        calibratedBody:{length:solidLength,width:solidWidth,hullVertices:measuredSedanHull.length},
        simulationOwner:"NH012",visualOwner:"GEN-VEH-009",
      });
      // Load the eight final ambient sources exactly once per district.
      // The intentionally disabled legacy mission keeps its original renderer.
      status("Loading final North Heights traffic fleet");
      const fleetSources=traffic.blockLocal?await loadFleetSources(scene,diagnostics?.ledger,mobileBudget,diagnostics?.trafficShells):undefined;
      if(closed){for(const source of fleetSources?.values()??[])disposeFleetSource(source);return controller;}
      traffic3D=fleetSources
        ?createNorthHeightsSedanTraffic009(scene,traffic.graph,fleetSources,diagnostics?.ledger,trafficVisualsEnabled,diagnostics?.fleetDrawBatches!==false,mobileBudget&&diagnostics?.trafficShells===true)
        :trafficVisualsEnabled
          ?createNorthHeightsSedanTraffic009(scene,traffic.graph)
          :createNorthHeightsSedanTraffic009(scene,traffic.graph,undefined,undefined,false);
      // Use the SAME measured source axles as GEN-VEH-009 for rider camera height.
      const front=sourceWheelFit007("sedan","frontLeft");
      const rear=sourceWheelFit007("sedan","rearLeft");
      const other=sourceWheelFit007("sedan","frontRight");
      trafficWheelbase=Math.abs((front.center[2]??0)-(rear.center[2]??0));
      trafficTrack=Math.abs((front.center[0]??0)-(other.center[0]??0));
      const initialTrafficViews=traffic3D.update(traffic.snapshot(),new Set());
      console.info("[GEN-VEH-009] Accepted source-native traffic",{
         liveCars:traffic.population,blockLocal:traffic.blockLocal,
         vehicleViews:initialTrafficViews.vehicles3D,
         renderModel:fleetSources?"final eight-car source fleet":"sedan",
         dots:0,movingGLBs:initialTrafficViews.sourceGLBs,
      });
      console.info("[NH-012] directed lane traffic initialized",{
        nodes:traffic.graph.nodes.size,directedLanes:traffic.graph.edges.size,
        turns:traffic.graph.connectors.size,agents:traffic.population,
      });
      vehicleObstacles=solidField;
    }
    const solidField=vehicleObstacles;
    if(trafficFeatures.pedestrians){
      // Ambient play owns only local pedestrians. Keep the disabled authored
      // mission's legacy actor identities available via its explicit opt-in.
      pedestrians=trafficFeatures.finch
        ?new NorthHeightsPedestrianSimulator001(world.lotSpecs,world.treeLocations)
        :new NorthHeightsPedestrianSimulator001(world.lotSpecs,world.treeLocations,true);
      if(solidField)pedestrians.setVehicleOccupancy((x,z)=>solidField.personClear({x,z}));
      if(pedestrians.blockLocal){
        pedestrians.setPresentationAdmission(id=>pedestrianCharacters?.isPresented(id)??false);
        pedestrians.setCrossingAdmission((from,to)=>pedestrianCrossingClear(from,to,
          traffic?.agents.map(a=>({x:a.x,z:a.z,heading:a.heading,length:a.length,
            speed:traffic!.isManualDriving(a.id)?traffic!.manualSignedSpeed(a.id):a.speed}))??[]));
      }
      pedestrians.setPlayerOccupancy(()=>ridingSedanId||machineView||!walk
        ?null:walk.physics.playerPosition(),northHeightsGround);
      console.info("[PED-002] pedestrian graph and independent simulator initialized",{
        agents:pedestrians.population,blockLocal:pedestrians.blockLocal,nodes:pedestrians.graph.nodes.size,
        doorways:pedestrians.graph.entrances.size,parks:pedestrians.graph.parks.length,
        crossings:pedestrians.graph.crossings,unreachable:pedestrians.graph.unreachable,
        characterGLBs:0,
      });
    }
    if(trafficFeatures.dianeMission&&traffic&&pedestrians){
      const assignedDianeCar=traffic.agents[61];
      if(!assignedDianeCar)throw Error("LVL-001 car identity missing");
      dianeLevel=new DianeLevel001(pedestrians,traffic,assignedDianeCar.id,
        readDianeProgress001(),view=>onDianeMissionChange?.(view));
      const dianeHull=solidVehicleHandles.get(dianeLevel.carId);
      if(dianeHull){
        const car=dianeLevel.car;
        const carPoint=sedanRoadPosition(car);
        dianeHull.update({x:carPoint.x,y:carPoint.y,z:carPoint.z,heading:car.heading});
        walk.physics.commitSolidTrafficPositions();
      }
      dianeLabel=createDianeWorldLabel001(scene);
      dianeCarMarker=createDianeCarMarker008(scene);
    }
    // Stage 6: the six parked GLBs are not imported, preloaded, instantiated
    // or added to Rapier in North Heights. Parking pads may remain empty.
    // Exterior-only buildings: keep structural floors/lifts but register no traversable interiors.
    buildingInteriors=[];
    status("Loading Agent Reese and his embedded animations");
    actor=createReesePlayer001(scene);
    await actor.ready;
    if(closed)return controller;
    actor.setCombatShotHandlers((weapon,muzzle)=>{
      if(!walk)return;
      const player=walk.physics.playerPosition();
      // The camera can be in front of Reese. Impacts follow his weapon.
      let direction=firstPersonCameraActive||reeseAiming?camera.getForwardRay().direction:
        new Vector3(Math.sin(headingYaw),0,Math.cos(headingYaw));
      const crowd=streetPeople();
      const targets=crowd.filter(a=>!fallen(a)).map(a=>({id:a.id,x:a.x,y:northHeightsGround(a.x,a.z)+.92,z:a.z}));
      if(squad)targets.push(...squad.targets());
      if(reeseAiming&&!firstPersonCameraActive){
        const aim=walk.physics.soundContact(camera.position,direction,targets);
        if(aim)direction=new Vector3(aim.point.x,aim.point.y,aim.point.z).subtract(muzzle).normalize();
      }
      const hit=walk.physics.soundContact(firstPersonCameraActive?camera.position:muzzle,direction,targets);
      if(hit?.personId&&squad){
        const unit=squad.game.hit(hit.personId,weapon);
        if(unit){
          vehicleAudio.hostile("hit",hit.distance);
          showArmor=1.5;
          const kills=squad.game.kills;
          onInvasion?.({phase:kills===quota?"clear":"active",kills,gun:unit.gun,armor:unit.hp});
        }
      }
      if(pedestrians?.blockLocal)reactions.danger(pedestrians,crowd,muzzle,hit?.personId);
      vehicleAudio.weaponShot(weapon,{
        distance:Vector3.Distance(camera.position,muzzle),indoor:interiorId!==null,
        floor:surfaceAt(player),
        hit:hit&&!hit.personId?{distance:hit.distance,surface:hit.metal?"metal":hit.floor?surfaceAt(hit.point):"concrete"}:null,
      });
    },(weapon,cue)=>vehicleAudio.weaponHandling(weapon,cue),()=>vehicleAudio.releaseBurst());
    actor.setControlled(true);
    const initial=walk.physics.playerPosition();
    actor.updateControlled(initial,0,0,1/60,false,false,0);
    status("Loading the UAL Soldier and locomotion clips");
    humanoid=await loadMeridiaCharacterTrial(scene,true);
    if(closed)return controller;
    const actorCount=actor.poseReport.meshCount+humanoid.report().meshCount;
    setActiveCharacter(settings.enableCharacter,true);
    if(closed)return controller;
    mode="walk";
    onModeChange?.("walk");
    physicsAccumulator=0;
    applyGraphics();
    yaw=initialYaw;pitch=initialPitch;
    const spawn=walk.physics.playerPosition();
    setCameraAt(spawn);
    horizon?.update(spawn,settings.buildingRange);
    buildingGeometry?.buildingStream?.update(spawn,false,buildingRadius(settings.buildingRange));
    treeHandle?.update(new Vector3(spawn.x,spawn.y,spawn.z),1);
    updateLocation(true);
    const loadLamps=async()=>{
      return loadNorthHeightsStreetLamps012(scene,northHeightsGround,mobile,world.treeLocations,horizon?.instanceRadius)
        .then(renderer=>{
          if(closed){renderer.dispose();return;}
          lampHandle=renderer;
          solidField?.activateLampPoles();
          renderer.setTime(lampTime);
          const player=ridingAgent()??(walk?walk.physics.playerPosition():null);
          renderer.update(!machineView&&player?new Vector3(player.x,northHeightsGround(player.x,player.z),player.z):camera.position,1);
          console.info("[NH-LAMP-012] Owner GLB streetlight grid active",{
            planned:renderer.total,sourceMeshes:renderer.sources,
            geometryLoading:"complete",instances:"distance culled",
            individualGLBImports:2,physicsActors:0,
          });
        }).catch(error=>{
          if(!closed)console.error("[NH-LAMP-012] Owner GLB streetlights unavailable",error);
        });
    };
    if(mobileBudget){
      // Complete the initial lamp import while the loading overlay is still
      // visible. Never render partially built worlds or queue offscreen
      // startup work ahead of the player's first swipe.
      status("Preparing North Heights streetlights");
      await loadLamps();
      if(closed)return controller;
    }
    status("North Heights WALK physics ready · "+world.count+
      " original buildings · "+world.streetCount+" connected street axes · "+
      (pedestrians?.population??0)+" pedestrians · "+
      (world.instanceCount+treeInstances).toLocaleString()+" geometry instances · "+
      treeCount+" GLB trees · "+(traffic?.population??0)+ " logical traffic agents / final block-local source fleet, deterministic paint variation, zero dots · 0 parked GLB vehicle loads · "+actorCount+" character meshes · "+walk.buildingCount+" solid buildings · "+walk.surfaceCount+" walkable ground layers"+(treeError?" · TREE IMPORT FAILED: "+treeError:"")+
      " · "+Math.round(performance.now()-started)+" ms");
    // Loading completes only after the initialized world actually draws.
    scene.onAfterRenderObservable.addOnce(()=>{
      if(closed)return;
      playableDrawn=true;
      if(perf&&perfInstrumentation&&walk){
        walk.physics.observeStep=(ms,cause)=>{if(!document.hidden&&!paused)perf.physicsStep(ms,cause);};
        if(diagnostics?.detailed)walk.physics.observePlayerQuery=ms=>{if(!document.hidden&&!paused)perf.playerQuery(ms);};
      }
      onFirstPlayableFrame?.();
      if(trafficFeatures.finch)void finchSuite?.loadFinch();
      // Exact profile continues the accepted post-ready streetlamp streaming.
      if(!mobileBudget)void loadLamps();
      // Do not extend North Heights' critical first-playable load with 60 GLBs.
      // Pedestrians without a loaded valid GLB remain visually absent.
      if(!trafficFeatures.pedestrians||pedestrianLoading||pedestrianCharacters)return;
      pedestrianLoading=true;
      void loadNorthHeightsPedestrianCharacters001(scene,northHeightsGround,mobile,
        message=>console.info("[PED-001 optimized]",message),()=>closed,!trafficFeatures.finch,
        actor?.pedestrianClips,(a,side,running,y)=>vehicleAudio.pedestrianStep(a,y,{
          kind:"step",side,strength:running?.88:.57,surface:axleSurface(a.x,a.z)}))
        .then(renderer=>{
          if(closed){renderer.dispose();return;}
          pedestrianCharacters=renderer;
          console.info("[PED-002] distinct NPC appearances available for bounded streaming",{
            available:60,resident:renderer.loadedAppearances,pool:renderer.pooled,
            sourceBytes:PED002_NPC_TOTAL_BYTES,vehicleAgents:traffic?.population,
          });
        }).catch(error=>{
          if(closed)return;
          pedestrianLoadError=error instanceof Error?error.message:String(error);
          console.error("[PED-002] NPC renderer initialization failed",error);
          onFeedback?.("Pedestrian models unavailable; no substitute visuals rendered");
        }).finally(()=>{pedestrianLoading=false;});
    });
    bootReady=true;
  } catch (error) {
    status("North Heights reconstruction failed: "+(error instanceof Error?error.message:String(error)));
    console.error("[NH-REBUILD-001] procedural generation failed",error);
  }
  return controller;
}
