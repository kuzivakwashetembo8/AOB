/** NH-006: apply the accepted GTD render-clarity model to isolated North Heights. */
import {capRenderHardwareScale,renderHardwareScale} from "@/game/renderer/render-clarity";
import type {Settings} from "@/ui/menus/settings-state";

export function northHeightsHardwareScale006(settings:Settings,input:{
  dpr:number;coarse:boolean;width:number;height:number;
}):number {
  const base=renderHardwareScale({
    mode:settings.renderClarity,
    renderScalePercent:settings.renderScalePercent,
    devicePixelRatio:input.dpr,
    coarsePointer:input.coarse,
    cssWidth:input.width,
    cssHeight:input.height,
  });
  // Render clarity is the user's explicit pixel-density selection.
  // Presets then scale GPU budget without replacing that preference.
  const multiplier=settings.quality==="Low"?1.5:
    settings.quality==="Medium"?1.22:
    settings.quality==="Ultra"?.85:1;
  return Math.max(.35,base*multiplier);
}
export function northHeightsFrameLimit006(value:string):number{
  if(value==="30")return 30;
  if(value==="60")return 60;
  if(value==="120")return 120;
  return Infinity;
}
export function northHeightsTouchStyle006(settings:Settings){
  return {
    "--control-opacity":settings.opacity/100,
    "--control-scale":settings.scale/100,
    "--joystick-size":`${settings.joystickSize}px`,
  };
}

// Babylon divides CSS dimensions by this value. Physical resolution is
// independent of the scene quality preset for Native and Custom.
export function mobileFleetScale(
  settings:Pick<Settings,"renderClarity"|"renderScalePercent"|"quality">,
  display:{width:number;height:number;dpr:number},
  autoDivider=1,
){
  const {width,height}=display;
  const dpr=Number.isFinite(display.dpr)&&display.dpr>0?display.dpr:1;
  const mode=settings.renderClarity;
  if(mode==="Native"||mode==="Custom"){
    return renderHardwareScale({mode,devicePixelRatio:dpr,coarsePointer:true,
      renderScalePercent:settings.renderScalePercent,cssWidth:width,cssHeight:height});
  }
  // Stable targets across common phone/tablet sizes. Only Auto may adapt,
  // and only in a preview explicitly requesting adaptive scaling.
  const pixelBudget=mode==="Balanced"?800_000:mode==="Sharper"?2_000_000:1_100_000;
  const density=mode==="Balanced"?.8:mode==="Sharper"?1.15:1;
  const preset=settings.quality==="Low"?.72:settings.quality==="Medium"?.86:
    settings.quality==="Ultra"?1.17:1;
  const pixelsPerCss=Math.min(dpr*density,Math.sqrt(pixelBudget/Math.max(1,width*height)))*preset;
  return capRenderHardwareScale((mode==="Auto"?Math.max(1,Math.min(1.15,autoDivider)):1)/pixelsPerCss,width,height);
}
