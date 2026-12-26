import { expect, it, vi } from "vitest";
import { AimAssist, intendedOpponent } from "../game/experiments/aim-assist";

const eye = {x:0,y:1,z:0};
const forward = {x:0,y:0,z:1};
const near = {id:"near",x:0.52,y:1,z:10};
const far = {id:"far",x:1,y:1,z:20};

it("prefers the closest similarly aligned enemy, but respects more precise aim",()=>{
  expect(intendedOpponent(eye,forward,[far,near],()=>true)).toBe(near);
  const precise = {...far,x:0.5};
  expect(intendedOpponent(eye,forward,[near,precise],()=>true)).toBe(precise);
});
it("excludes obstructed, distant, off-axis and rear targets",()=>{
  const visible=vi.fn(t=>t!==near);
  expect(intendedOpponent(eye,forward,[near,{...far,z:-10},{...far,z:105},
    {...near,y:3},{...near,x:-1}],visible)).toBeUndefined();
  expect(visible).toHaveBeenCalledTimes(1);
  expect(intendedOpponent(eye,forward,[near,far],visible)).toBe(far);
});
it("leaves a manual drag untouched and assists on the next shot after release",()=>{
  const assist=new AimAssist(), select=vi.fn(()=>near);
  expect(assist.acquire(false,false,false,select)).toBeUndefined();
  expect(assist.acquire(true,true,false,select)).toBeUndefined();
  expect(select).not.toHaveBeenCalled();
  expect(assist.acquire(true,false,false,select)).toBe(near);
  expect(assist.acquire(true,false,false,()=>far)).toBeUndefined();
  assist.reset();
  expect(assist.acquire(true,false,false,()=>far)).toBe(far);
});
it("protects a direct manual hit from redirection or chaining in the same burst",()=>{
  const assist=new AimAssist(),select=vi.fn(()=>near);
  assist.acquire(true,false,true,select);
  assist.acquire(true,false,false,select);
  expect(select).not.toHaveBeenCalled();
});
