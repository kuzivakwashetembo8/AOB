import {describe,it,expect} from "vitest";
import {CharacterAudioState,northHeightsFootSurface,type CharacterAudioFrame} from "../game/audio/character/character-audio-001";
const base:CharacterAudioFrame={dt:1/60,grounded:true,speed:3.4,verticalVelocity:0,sprint:false,surface:"asphalt"};
describe("character audio",()=>{
 it("emits alternating distance-based steps, never idle steps",()=>{
  const state=new CharacterAudioState();
  const cues=Array.from({length:60},()=>state.update(base)).filter(Boolean);
  expect(cues.length).toBe(5);
  expect(cues[0]?.side).toBe(-1);expect(cues[1]?.side).toBe(1);
  expect(state.update({...base,speed:0})).toBeNull();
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
