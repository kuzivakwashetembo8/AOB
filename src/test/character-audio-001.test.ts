import {describe,it,expect} from "vitest";
import {CharacterAudioState,northHeightsFootSurface,type CharacterAudioFrame} from "../game/audio/character/character-audio-001";
const base:CharacterAudioFrame={dt:1/60,grounded:true,verticalVelocity:0,surface:"asphalt"};
describe("character audio",()=>{
 it("never generates extra steps from physics ticks",()=>{
  const state=new CharacterAudioState();
  for(let tick=0;tick<120;tick++)expect(state.update(base)).toBeNull();
 });
 it.each([12,24,30,60,120])("plays exactly two steps per Reese walk cycle at %i fps",fps=>{
  const clock=new CharacterAudioState().footsteps;
  let frame=0;
  const clip={to:64,isPlaying:true,getCurrentFrame:()=>frame};
  const sides:number[]=[];
  for(let i=0;i<=16*fps;i++){
   frame=(i*60/fps)%64;
   const foot=clock.sample(clip,"walk");
   if(foot!==null)sides.push(foot);
  }
  expect(sides).toEqual(Array.from({length:30},(_,i)=>i%2?-1:1));
 });
 it("follows the legs during aim, holds, skipped frames and gait changes",()=>{
  const state=new CharacterAudioState(),clock=state.footsteps;
  let frame=0;
  const aim={to:300,isPlaying:true,getCurrentFrame:()=>frame};
  const run={...aim,to:100};
  expect([0,3,3,48,55,98,2,8].map(n=>{
   frame=n;return clock.sample(aim,"walk",100);
  })).toEqual([null,1,null,null,-1,null,null,1]);
  expect([9,23,71,75,20,21].map(n=>{
   frame=n;return clock.sample(run,"run");
  })).toEqual([null,1,-1,null,null,1]);
  state.reset();frame=72;
  expect(clock.sample(run,"run")).toBeNull();
 });
 it("handles a plant at the UAL loop seam and drops backlogged steps",()=>{
  const clock=new CharacterAudioState().footsteps;
  let frame=0;
  const walk={to:100,isPlaying:true,getCurrentFrame:()=>frame};
  expect([48,51,99,0,0,15,98,53].map(n=>{
   frame=n;return clock.sample(walk,"ualWalk");
  })).toEqual([null,1,null,-1,null,null,1,1]);
 });
 it("emits jump and one landing after a real airborne interval",()=>{
  const state=new CharacterAudioState();state.update(base);
  expect(state.update({...base,grounded:false,verticalVelocity:5})?.kind).toBe("jump");
  for(let i=0;i<20;i++)expect(state.update({...base,grounded:false,verticalVelocity:-5})).toBeNull();
  expect(state.update(base)?.kind).toBe("land");
  expect(state.update(base)).toBeNull();
 });
 it("does not emit a landing on reset or short curb contact loss",()=>{
  const state=new CharacterAudioState();state.update(base);
  state.update({...base,grounded:false,verticalVelocity:-1});
  expect(state.update(base)).toBeNull();state.reset();expect(state.update(base)).toBeNull();
 });
 it("classifies road, sidewalk, block and interior",()=>{
  expect(northHeightsFootSurface(0,20,false)).toBe("asphalt");
  expect(northHeightsFootSurface(6,20,false)).toBe("pavement");
  expect(northHeightsFootSurface(20,20,false)).toBe("grass");
  expect(northHeightsFootSurface(20,20,true)).toBe("tiles");
 });
});
