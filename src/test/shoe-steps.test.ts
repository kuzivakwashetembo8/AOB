import { readFileSync } from "node:fs";
import { expect, it, vi } from "vitest";
import { ShoeSteps } from "../game/audio/character/shoe-steps";

it("keeps each recorded contact and its scuff within one 280 ms slot", () => {
  const wav = readFileSync("src/game/audio/character/shoe-steps.wav");
  expect(wav.readUInt32LE(24)).toBe(24000);
  const start = wav.indexOf("data") + 8;
  const samples = new Int16Array(wav.buffer, wav.byteOffset + start, (wav.length-start)/2);
  expect(samples.length).toBe(6*6720);
  for (let i=0; i<samples.length; i+=6720) {
    const peak = (a:number,b:number) => Math.max(...samples.slice(i+a,i+b).map(Math.abs));
    expect(peak(0,480)).toBeGreaterThan(500);
    expect(peak(1440,3600)).toBeGreaterThan(2000);
    expect(peak(6240,6720)).toBe(0);
  }
});

it("plays one take immediately per plant and rotates through hard and soft slots", () => {
  const start = vi.fn();
  const node = {connect:vi.fn(),disconnect:vi.fn(),start,playbackRate:{},gain:{},Q:{},frequency:{}};
  const ctx = {currentTime:9,createBufferSource:()=>node,createBiquadFilter:()=>node,
    createGain:()=>node} as unknown as AudioContext;
  const shoes = new ShoeSteps({} as AudioBuffer);
  for (const surface of ["asphalt","pavement","tiles","grass","grass","grass","asphalt"] as const)
    shoes.play(ctx,{} as AudioNode,{kind:"step",side:1,strength:.55,surface},.19);
  expect(start.mock.calls).toEqual([0,1,2,3,4,5,0].map(i=>[9,i*.28,.28]));
});
