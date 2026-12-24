import {describe,expect,it,vi} from "vitest";
import {startWorldOpt001BrowserSession} from "../game/performance/world-opt-001-browser";
describe("playable-render diagnostics",()=>{
 it("records actual renders and touch latency without a RAF or periodic UI update",()=>{
   const w={requestAnimationFrame:vi.fn(),cancelAnimationFrame:vi.fn(),setInterval:vi.fn(),clearInterval:vi.fn()};
   const d={hidden:false,addEventListener:vi.fn(),removeEventListener:vi.fn()};
   const session=startWorldOpt001BrowserSession({search:"?worldPerf=1",actualRenderFrames:true,
      windowObject:w,documentObject:d,metrics:()=>({"traffic.population":8})})!;
   session.renderedFrame(100,null);
   session.renderedFrame(116,35);
   session.renderedFrame(138,65);
   session.pause();
   session.renderedFrame(900,null);
   session.renderedFrame(916,12);
   const snapshot=session.snapshot();
   expect(snapshot.samples.count).toBe(3);
   expect(snapshot.samples.maxMs).toBe(22);
   expect(snapshot.metrics["touch.render.p95Ms"]).toBe(65);
   expect(snapshot.metrics["touch.render.samples"]).toBe(3);
   expect(snapshot.metrics["traffic.population"]).toBe(8);
   expect(snapshot.metrics["game.actualRenderFrames"]).toBe(1);
   expect(w.requestAnimationFrame).not.toHaveBeenCalled();
   expect(w.setInterval).not.toHaveBeenCalled();
   session.stop();
   session.renderedFrame(1000,100);
   expect(session.snapshot().samples.count).toBe(3);
 });
 it("is disabled without explicit query opt-in",()=>{
   expect(startWorldOpt001BrowserSession({search:"",actualRenderFrames:true})).toBeNull();
 });
});
