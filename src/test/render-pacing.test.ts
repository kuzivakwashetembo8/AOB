import {describe,expect,it} from "vitest";
import {RenderPacer} from "../game/performance/render-pacing";
describe("render pacing",()=>{
 it.each([60,90,120,144])("honours 60 FPS on a %iHz display without rounding down",hz=>{
   const pacer=new RenderPacer();
   const frames=Array.from({length:hz},(_,i)=>pacer.next(i*1000/hz,60)).filter(x=>x!==null);
   expect(frames.length).toBeGreaterThanOrEqual(59);
   expect(frames.length).toBeLessThanOrEqual(60);
   expect(frames.reduce((a,b)=>a+b,0)).toBeCloseTo(1,1);
 });
 it("does not attempt catch-up rendering or accumulate pause time",()=>{
   const p=new RenderPacer();
   expect(p.next(0,60)).not.toBeNull();
   expect(p.next(500,60)).toBe(.05);
   expect(p.next(501,60)).toBeNull();
   p.reset();
   expect(p.next(10000,60)).toBeCloseTo(1/60);
 });
 it("resets cleanly when the frame limit changes",()=>{
   const p=new RenderPacer();
   p.next(0,30);
   expect(p.next(11,30)).toBeNull();
   expect(p.next(12,Infinity)).not.toBeNull();
 });
});
