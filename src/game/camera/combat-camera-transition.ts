/** Gunfire owns the brief rifle presentation; equipping the P-19 holds it.
 * Independent of input device, animation duration, and stored POV settings. */
export const COMBAT_CAMERA_ENTER_MS=100;
export const COMBAT_CAMERA_GRACE_MS=250;
export const COMBAT_CAMERA_RETURN_MS=150;

export interface CombatCameraState {
 readonly shotUntilMs:number;
 /** Linear transition time, converted to eased position in the renderer. */
 readonly progress:number;
}
export function resetCombatCamera():CombatCameraState{
 return {shotUntilMs:0,progress:0};
}
export function recordCombatCameraShot(state:CombatCameraState,nowMs:number):CombatCameraState{
 if(!Number.isFinite(nowMs))return state;
 return {...state,shotUntilMs:nowMs+COMBAT_CAMERA_GRACE_MS};
}
export function combatCameraEngaged(state:CombatCameraState,nowMs:number,equippedP19=false):boolean{
 return equippedP19||state.progress>0||nowMs<state.shotUntilMs;
}
export function advanceCombatCamera(state:CombatCameraState,nowMs:number,dt:number,
 eligible:boolean,equippedP19=false):CombatCameraState{
 if(!eligible)return resetCombatCamera();
 const elapsed=Number.isFinite(dt)?Math.max(0,dt)*1000:0;
 const firingMs=equippedP19?elapsed:state.shotUntilMs>0?Math.max(0,Math.min(elapsed,state.shotUntilMs-(nowMs-elapsed))):0;
 // Split a frame which crosses the hold deadline. A new shot during return
 // reverses the same progress instead of restarting the transition.
 const entered=Math.min(1,state.progress+firingMs/COMBAT_CAMERA_ENTER_MS);
 const progress=Math.max(0,entered-(elapsed-firingMs)/COMBAT_CAMERA_RETURN_MS);
 return {shotUntilMs:equippedP19?0:state.shotUntilMs,progress:progress<1e-8?0:progress};
}
export function combatCameraBlend(state:CombatCameraState):number{
 const t=state.progress;
 return t*t*(3-2*t);
}
