import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { crashOffset, engineLoops, engineMix } from "./car-sounds";
import { acousticStep021 } from "./vehicle-audio-model-021";

function mix(signedSpeedMps:number,throttle:number,braking=0) {
  let state=acousticStep021({signedSpeedMps,throttle,braking},undefined,.05);
  for(let i=0;i<100;i++)state=acousticStep021({signedSpeedMps,throttle,braking},state,.05);
  return engineMix(state);
}

it("separates idle, rolling and loaded engine tones, settling at the limiter",()=>{
  const idle=mix(0,0),cruise=mix(6,0),pull=mix(6,1),limit=mix(10.4,1);
  expect(idle.gains).toEqual([1,0,0]);
  expect(cruise.gains[1]).toBeGreaterThan(.9);
  expect(pull.gains[2]).toBeGreaterThan(.9);
  expect(pull.hz).toBeGreaterThan(cruise.hz);
  expect(pull.volume).toBeGreaterThan(limit.volume);
  expect(mix(6,0,1).volume).toBeLessThan(pull.volume);
  for(const speed of [-4,0,1,2,4,6,8,10,15]){
    const m=mix(speed,.6);
    expect(m.gains.reduce((sum,g)=>sum+g*g,0)).toBeCloseTo(1);
  }
});

it("keeps engine seams smooth and the collision tail outside all loops",()=>{
  const wav=readFileSync("src/game/audio/vehicle/car-sounds.wav");
  const offset=wav.indexOf("data")+8;
  const pcm=new Int16Array(wav.buffer,wav.byteOffset+offset,(wav.length-offset)/2);
  expect(wav.readUInt32LE(24)).toBe(24000);
  for(const {start,end} of engineLoops){
    const loop=pcm.slice(Math.round(start*24000),Math.round(end*24000));
    expect(Math.abs(loop[0]!-loop[loop.length-1]!)).toBeLessThan(600);
    expect(end).toBeLessThanOrEqual(crashOffset);
  }
  const crash=pcm.slice(Math.round(crashOffset*24000));
  expect(Math.max(...crash)).toBeGreaterThan(15000);
  expect(crash.slice(-300).every(v=>v===0)).toBe(true);
});
