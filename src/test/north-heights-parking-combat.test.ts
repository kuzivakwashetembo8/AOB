import {AssetContainer,NullEngine,Scene,SceneLoader,TransformNode,Vector3} from "@babylonjs/core";
import {afterEach,describe,expect,it,vi} from "vitest";
import {combatTargetDistance,createParkingCombat,retainParkingEncounterClips} from "@/game/combat/north-heights-parking-combat";
import {CARASPACE_LOT,inCaraspaceTerritory,type ParkingCombatView} from "@/game/combat/north-heights-parking-objective";

afterEach(()=>vi.restoreAllMocks());

function createTestScene(){
    const engine=new NullEngine(),scene=new Scene(engine);
    const container=new AssetContainer(scene);
    vi.spyOn(container,"instantiateModelsToScene").mockImplementation(()=>({
      rootNodes:[new TransformNode("mock-enemy",scene)],
      skeletons:[],animationGroups:[],dispose(){this.rootNodes[0]?.dispose();},
    }));
    vi.spyOn(SceneLoader,"LoadAssetContainerAsync").mockResolvedValue(container);
    return {engine,scene};
}

describe("North Heights parking lot encounter",()=>{
  it("disposes unused source animation groups before they can be cloned",()=>{
    const idle={name:"Idle",dispose:vi.fn()};
    const run={name:"Run",dispose:vi.fn()};
    const paddle={name:"Paddle kayak",dispose:vi.fn()};
    const groups=[idle,run,paddle];
    retainParkingEncounterClips(groups);
    expect(groups).toEqual([idle,run]);
    expect(paddle.dispose).toHaveBeenCalledOnce();
    expect(idle.dispose).not.toHaveBeenCalled();
  });

  it("uses a pursuit boundary beyond the trigger lot",()=>{
    const outsideLot={x:CARASPACE_LOT.x+CARASPACE_LOT.width/2+6,z:CARASPACE_LOT.z};
    expect(inCaraspaceTerritory(outsideLot)).toBe(false);
    expect(inCaraspaceTerritory(outsideLot,true)).toBe(true);
    expect(inCaraspaceTerritory({x:outsideLot.x+30,z:outsideLot.z},true)).toBe(false);
  });

  it("hits the near edge of a target and rejects off-axis or rear targets",()=>{
    const forward=new Vector3(0,0,1), origin=Vector3.Zero();
    expect(combatTargetDistance(origin,forward,new Vector3(0,0,5),.5)).toBe(4.5);
    expect(combatTargetDistance(origin,forward,new Vector3(1,0,5),.5)).toBe(Infinity);
    expect(combatTargetDistance(origin,forward,new Vector3(0,0,-5),.5)).toBe(Infinity);
  });

  it("pursues outside the lot, respects cover, applies one death, and resets the encounter",async()=>{
    const {engine,scene}=createTestScene();
    let blocked=false;
    const states:ParkingCombatView[]=[];
    const combat=await createParkingCombat(scene,()=>0,(_o,_d,range)=>blocked?0:range,
      value=>states.push(value),()=>{});
    try {
      expect(combat!.workload.resident).toBe(0);
      const home=CARASPACE_LOT.stalls[0]!;
      combat!.update(.05,{x:home.x,y:1,z:home.z-3});
      expect(states.at(-1)?.phase).toBe("engaged");
      expect(combat!.workload.resident).toBe(4);
      blocked=true;
      combat!.shoot({x:home.x,y:1,z:home.z-3},new Vector3(0,0,1),100);
      expect(states.at(-1)?.remaining).toBe(4);
      blocked=false;
      combat!.shoot({x:home.x,y:1,z:home.z-3},new Vector3(0,0,1),100);
      expect(states.at(-1)?.remaining).toBe(3);
      combat!.update(.05,{x:CARASPACE_LOT.x+CARASPACE_LOT.width/2+6,y:1,z:CARASPACE_LOT.z});
      expect(states.at(-1)?.phase).toBe("engaged");
      combat!.update(.05,{x:CARASPACE_LOT.x+75,y:1,z:CARASPACE_LOT.z});
      expect(states.at(-1)).toMatchObject({phase:"approach",remaining:3});
      expect(combat!.workload.resident).toBe(0);
      combat!.reset();
      expect(states.at(-1)).toEqual({health:100,remaining:4,phase:"approach"});
    }finally{combat?.dispose();scene.dispose();engine.dispose();}
  });

  it("clears only after the final invader and stops combat when the player is down",async()=>{
    const {engine,scene}=createTestScene();
    const states:ParkingCombatView[]=[];
    let bursts=0;
    const combat=await createParkingCombat(scene,()=>0,(_o,_d,range)=>range,
      value=>states.push(value),()=>{bursts++;});
    try{
      const first=CARASPACE_LOT.stalls[0]!;
      const player={x:first.x,y:1,z:first.z-2};
      const aim=new Vector3(0,0,1);
      combat!.shoot(player,aim,100);
      expect(states).toHaveLength(0);
      combat!.update(.05,player);
      for(const home of CARASPACE_LOT.stalls.slice(0,4)){
        combat!.shoot({x:home.x,y:1,z:home.z-2},aim,100);
      }
      expect(states.at(-1)).toMatchObject({phase:"cleared",remaining:0});
      combat!.reset();
      for(let i=0;i<500&&!combat!.down;i++)combat!.update(.05,player);
      expect(states.at(-1)).toMatchObject({phase:"down",health:0});
      expect(bursts).toBeGreaterThan(1);
      const last=bursts;
      combat!.update(.05,player);
      combat!.shoot(player,aim,100);
      expect(bursts).toBe(last);
      expect(states.at(-1)?.remaining).toBe(4);
    }finally{combat?.dispose();scene.dispose();engine.dispose();}
  });
});
