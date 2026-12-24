import {describe,expect,it,vi} from "vitest";
import {MobileGpuGate,MobileResolutionBudget} from "../game/performance/mobile-render-budget";
describe("mobile GPU backpressure",()=>{
  const context=()=>{
    const gl={
      SYNC_GPU_COMMANDS_COMPLETE:1,ALREADY_SIGNALED:2,CONDITION_SATISFIED:3,TIMEOUT_EXPIRED:4,WAIT_FAILED:5,
      fenceSync:vi.fn(()=>({} as WebGLSync)),clientWaitSync:vi.fn(()=>4),deleteSync:vi.fn(),flush:vi.fn(),isContextLost:vi.fn(()=>false),
    };return gl;
  };
  it("never blocks or queues a second draw while a prior fence is pending",()=>{
    const gl=context(),gate=new MobileGpuGate(gl);
    expect(gate.canRender()).toBe(true);
    gate.submitted();expect(gl.fenceSync).toHaveBeenCalledWith(1,0);expect(gl.flush).toHaveBeenCalledOnce();
    expect(gate.canRender()).toBe(false);expect(gate.canRender()).toBe(false);
    expect(gl.clientWaitSync).toHaveBeenCalledWith(expect.anything(),0,0);
    expect(gate.skipped).toBe(2);expect(gl.fenceSync).toHaveBeenCalledOnce();
    gl.clientWaitSync.mockReturnValue(3);
    expect(gate.canRender()).toBe(true);expect(gl.deleteSync).toHaveBeenCalledOnce();
    gate.submitted();gate.reset();expect(gl.deleteSync).toHaveBeenCalledTimes(2);
  });
  it("fails open after driver WAIT_FAILED and releases a lost context",()=>{
    const gl=context(),gate=new MobileGpuGate(gl);
    gate.submitted();gl.clientWaitSync.mockReturnValue(5);
    expect(gate.canRender()).toBe(true);expect(gate.enabled).toBe(false);
    gate.submitted();expect(gl.fenceSync).toHaveBeenCalledOnce();
    const other=new MobileGpuGate(gl);other.submitted();gl.isContextLost.mockReturnValue(true);
    expect(other.canRender()).toBe(false);expect(gl.deleteSync).toHaveBeenCalledTimes(2);
  });
});
describe("mobile adaptive resolution",()=>{
  it("starts mobile preview on a conservative pixel budget without changing the normal default",()=>{
    expect(new MobileResolutionBudget().multiplier).toBe(1);
    expect(new MobileResolutionBudget(1,2.25,1.35).multiplier).toBe(1.35);
  });
  it("reduces scale only under sustained pressure and gradually recovers",()=>{
    const budget=new MobileResolutionBudget();
    let time=0;budget.observe(time);
    for(let i=0;i<5;i++){time+=100;budget.observe(time);}
    expect(budget.multiplier).toBe(1);
    for(let i=0;i<15;i++){time+=100;budget.observe(time);}
    expect(budget.multiplier).toBeGreaterThan(1);
    for(let i=0;i<100;i++){time+=100;budget.observe(time);}
    expect(budget.multiplier).toBe(2.25);
    const before=budget.multiplier;budget.resetTiming();time+=60000;budget.observe(time);
    expect(budget.multiplier).toBe(before);
    for(let i=0;i<1000;i++){time+=16;budget.observe(time);}
    expect(budget.multiplier).toBeLessThan(before);
    expect(budget.multiplier).toBeGreaterThanOrEqual(1);
  });
});
