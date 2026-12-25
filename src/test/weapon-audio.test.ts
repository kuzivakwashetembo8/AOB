import {expect,it} from "vitest";
import {WeaponMagazine,P19Magazine} from "../game/weapons/p19-magazine";
import {reportMix} from "../game/audio/weapon-sounds";
import {MeridianPhysics} from "../game/physics/rapier-world";

it("reloads only after a full magazine and emits ordered cues once even on slow frames",()=>{
  for(const mag of [new WeaponMagazine(0,1.95,30),new WeaponMagazine(0,1.65,30),new P19Magazine(.3,1.8)]){
    const cues:string[]=[],capacity=mag.rounds;
    const advance=(dt:number)=>mag.advance(dt,c=>cues.push(c));
    for(let i=0;i<capacity;i++){
      expect(mag.fire()).toBe(true);
      advance(.31);
    }
    expect(mag.fire()).toBe(false);
    expect(cues).toEqual(["remove"]);
    advance(1.01);
    expect(cues).toEqual(["remove","insert"]);
    advance(1);advance(.1);
    expect(cues).toEqual(["remove","insert","rack"]);
    expect(mag.rounds).toBe(capacity);
    expect(mag.fire()).toBe(true);
  }
});
it("gives interiors earlier reflections and rolls off distant reports",()=>{
  const street=reportMix({indoor:false,distance:4});
  const room=reportMix({indoor:true,distance:4});
  const far=reportMix({indoor:false,distance:40});
  expect(room.reflection).toBeLessThan(street.reflection);
  expect(room.echo).toBeGreaterThan(street.echo);
  expect(far.gain).toBeLessThan(street.gain);
  expect(far.cutoff).toBeLessThan(street.cutoff);
  expect(far.delay).toBeGreaterThan(0);
});
it("excludes the shooter, ignores misses and identifies a vehicle hit",async()=>{
  const world=await MeridianPhysics.create();
  const origin=world.playerPosition(),ahead={x:0,y:0,z:1};
  expect(world.soundContact(origin,ahead)).toBeNull();
  const car=world.addSolidTrafficVehicle({x:0,y:0,z:7,heading:0},4,2);
  world.world.step();
  const hit=world.soundContact(origin,ahead);
  expect(hit?.metal).toBe(true);
  expect(hit?.distance).toBeCloseTo(5);
  car.dispose();world.destroy();
});
