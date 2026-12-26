import {PistolIcon009} from "./game-glyphs";
import {useEffect,useState} from "react";
import {ArrowDown} from "@/ui/hud/game-glyphs";
import {Button} from "@/components/ui/button";
import type {GameAction,GameCommand} from "@/game/core/types";
import {Joystick,visibleTouchActions,SedanPassengerPedals} from "./touch-controls";

type Send=(command:GameCommand)=>void;

export function DesktopControls({
  contextActions,
  send,
  onAction,
  driving=false,
  flying=false,
  passenger=false,
  armed=false,
  combatEnabled=true,
}:{
  contextActions?:React.ReactNode;
  send:Send;
  onAction:(action:GameAction)=>void;
  driving?:boolean;
  flying?:boolean;
  passenger?:boolean;
  armed?:boolean;
  combatEnabled?:boolean;
  canEnterVehicle?:boolean;
  canExitVehicle?:boolean;
}){
  const [lowCrouch,setLowCrouch]=useState(false);
  useEffect(()=>{if(!armed)setLowCrouch(false);},[armed]);
  const canShowActions=driving ? false : !passenger;
  const visibleActions=(canShowActions?visibleTouchActions(false,flying):[])
    .filter(action=>action.action!=="combat"||combatEnabled)
    .flatMap(action=>action.action==="sprint"&&armed&&!driving&&!passenger&&!flying
      ?[action,{action:"crouch" as GameAction,label:"Low crouch",icon:ArrowDown}]
      :[action]);
  return(
    <div className={`touch-controls desktop-controls ${driving&&passenger?"driving-arrow-mode":""} ${driving?"gtd-driving":flying?"gtd-flying":"gtd-walking"}`} aria-label="Desktop on-screen controls">
      {driving&&passenger?<SedanPassengerPedals send={send} haptics={false}/>:<Joystick send={send}/>}
      <div className="touch-actions" aria-label="Action controls">
        {contextActions}
        {visibleActions.map(({action,label,icon:BaseIcon})=>{
          const Icon=action==="combat"&&armed?PistolIcon009:BaseIcon;
          const actualLabel=action==="combat"?(armed?"Fire pistol":"Punch"):label;
          return(
            <Button
              variant="control"
              className={`desktop-control-button gtd-uniform-action gtd-action-${action}`}
              aria-label={actualLabel}
              title={actualLabel}
              aria-pressed={action==="crouch"?lowCrouch:undefined}
              key={action}
              onPointerDown={event=>{
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                if(action==="crouch"){
                  const next=!lowCrouch;setLowCrouch(next);
                  send({type:"action",action,pressed:next});
                }else send({type:"action",action,pressed:true});
                onAction(action);
              }}
              onPointerUp={()=>{if(action!=="crouch")send({type:"action",action,pressed:false});}}
              onPointerCancel={()=>{if(action!=="crouch")send({type:"action",action,pressed:false});}}
              onLostPointerCapture={()=>{if(action!=="crouch")send({type:"action",action,pressed:false});}}
              onClick={event=>{
                if(event.detail===0){
                  if(action==="crouch"){
                    const next=!lowCrouch;setLowCrouch(next);
                    send({type:"action",action,pressed:next});
                  }else{
                    send({type:"action",action,pressed:true});
                    send({type:"action",action,pressed:false});
                  }
                  onAction(action);
                }
              }}
            >
              <Icon size={30}/>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
