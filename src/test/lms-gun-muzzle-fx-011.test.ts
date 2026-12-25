import {expect,it} from "vitest";
import {Mesh,NullEngine,Scene,Vector3} from "@babylonjs/core";
import {createReeseMuzzleSpark010} from "../game/character/reese-muzzle-spark-010";

it("keeps a single unlit, non-pickable flare on the muzzle through recoil without illuminating the gun",()=>{
  const engine=new NullEngine(),scene=new Scene(engine);
  const tip=new Vector3(1,1.4,2);
  const fx=createReeseMuzzleSpark010(scene,()=>tip);
  const flare=scene.meshes[0]!;
  const gun=new Mesh("barrel assembly",scene),wall=new Mesh("wall",scene);
  fx.excludeWeapon([gun]);
  const light=scene.lights[0]!;
  expect(light.range).toBe(5);
  expect(flare.isEnabled()).toBe(false);
  expect(flare.isPickable).toBe(false);
  for(const weapon of ["m4a1","mpx9","p19"]){
    fx.emit(tip,weapon);
    expect(flare.position.equals(tip)).toBe(true);
    expect(flare.scaling.x).toBeLessThan(.11);
    tip.y+=.012;
    fx.update(.1);
    scene.onBeforeRenderObservable.notifyObservers(scene);
    expect(flare.isEnabled()).toBe(true);
    expect(flare.position.equals(tip)).toBe(true);
    expect(light.canAffectMesh(gun)).toBe(false);
    expect(light.canAffectMesh(wall)).toBe(true);
    expect(light.intensity).toBe(weapon==="m4a1"?200:weapon==="mpx9"?135:100);
    fx.update(.06);
    expect(light.intensity).toBeGreaterThan(0);
    fx.update(.04);
    expect(light.intensity).toBe(0);
    expect(flare.isEnabled()).toBe(false);
  }
  for(let i=0;i<30;i++)fx.emit(tip,"m4a1");
  expect(fx.emitted).toBe(33);
  expect(scene.meshes).toHaveLength(3);
  expect(scene.lights).toHaveLength(1);
  fx.clear();
  expect(flare.isEnabled()).toBe(false);
  fx.dispose();
  expect(scene.meshes).toHaveLength(2);
  expect(scene.lights).toHaveLength(0);
  scene.dispose();engine.dispose();
});
