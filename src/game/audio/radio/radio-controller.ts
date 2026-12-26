import {RadioTelemetry} from "./radio-telemetry";
import {RADIO_STATIONS} from "./radio-stations";
import type {RadioStation} from "./radio-stations";
export type RadioStatus = "off" | "connecting" | "playing" | "buffering" | "error";
export interface RadioPreferences { enabled: boolean; selectedStationId: string | null; volume: number; }
const KEY = "gtd.radio.preferences.v1";
const defaults: RadioPreferences = {enabled:true,selectedStationId:null,volume:0.5};
type Track={url:string;title:string;artist?:string};
const localTracks:readonly Track[]=[
  {url:"/Watchamacallit.mp3",title:"Watchamacallit",artist:"kuzivakwashetembo8"},
];
const stations=["Heights FM","Meridian Radio","Finch Underground","South Ward FM"];
export function trackMetadata(track:Track){
  return {title:track.title,artist:track.artist?.trim()||stations[Math.floor(Math.random()*stations.length)]!};
}
export class RadioController {
  private audio: HTMLAudioElement | null = null;
  private fallbackActive = false;
  private index=0;
  private musicPaused=false;
  private metadata=trackMetadata(localTracks[0]!);
  private get fallbackUrl(){return localTracks[this.index]!.url;}
  skip(delta:-1|1){
    if(!this.inVehicle||!this.prefs.enabled)return;
    this.index=(this.index+delta+localTracks.length)%localTracks.length;
    this.metadata=trackMetadata(localTracks[this.index]!);
    this.stop();this.musicPaused=false;
    void this.playFallback("primary_music");
  }
  togglePlayback(){
    if(!this.inVehicle||!this.prefs.enabled||!this.audio)return;
    if(this.musicPaused){
      this.musicPaused=false;
      void this.audio.play().catch(()=>{this.musicPaused=true;this.notify();});
    }else{this.audio.pause();this.musicPaused=true;}
    this.notify();
  }
  private readonly telemetry = new RadioTelemetry();
  private generation = 0;
  private inVehicle = false;
  private paused = false;
  private hidden = false;
  private status: RadioStatus = "off";
  private prefs: RadioPreferences = {...defaults};
  private station: RadioStation | null = null;
  private listeners = new Set<() => void>();
  constructor() {
    if(typeof window !== "undefined") {
      try { const value = JSON.parse(localStorage.getItem(KEY) || "null"); if(value && typeof value === "object") this.prefs = {enabled:value.enabled !== false, selectedStationId:typeof value.selectedStationId === "string" ? value.selectedStationId : null, volume:typeof value.volume === "number" && Number.isFinite(value.volume) ? Math.max(0,Math.min(1,value.volume)) : 0.5}; } catch { /* ignore corrupt preferences */ }
    }
  }
  subscribe(listener:()=>void) { this.listeners.add(listener); return ()=>{this.listeners.delete(listener);}; }
  getSnapshot() { return {track:this.metadata,musicPaused:this.musicPaused,status:this.status,station:this.station,preferences:{...this.prefs}}; }
  private notify() { for(const listener of this.listeners) listener(); }
  private persist() { try { localStorage.setItem(KEY,JSON.stringify(this.prefs)); } catch { /* storage optional */ } this.notify(); }
  private ensureAudio() { if(!this.audio) { this.audio = new Audio(); this.audio.preload = "none"; this.audio.addEventListener("waiting",()=>{if(this.status==="playing"){this.status="buffering";this.telemetry.record("buffering",{stationId:this.station?.id,audio:this.audio});this.notify();}}); this.audio.addEventListener("playing",()=>{if(this.inVehicle&&!this.paused&&!this.hidden){this.status="playing";this.telemetry.record("playing",{stationId:this.station?.id,audio:this.audio});this.notify();}}); this.audio.addEventListener("error",()=>{if(this.inVehicle){this.status="error";this.telemetry.record("media_error",{stationId:this.station?.id,audio:this.audio});this.notify();if(!this.fallbackActive)void this.playFallback("media_error");}}); } return this.audio; }
  private stop() { this.musicPaused=false;this.generation++; if(this.audio){this.audio.pause();this.audio.removeAttribute("src");this.audio.load();} this.fallbackActive=false;this.status="off";this.telemetry.record("stopped",{stationId:this.station?.id});this.notify(); }
  async tune(station:RadioStation) { if(!station.streamUrl.startsWith("https://")) return; this.station=station;this.telemetry.record("station_selected",{stationId:station.id});this.prefs.selectedStationId=station.id;this.persist();await this.play(); }
  private async play() { if(!this.prefs.enabled||!this.inVehicle||this.paused||this.hidden)return;if(RADIO_STATIONS.length===0){this.telemetry.record("no_stations",{reason:"radio_decommissioned"});await this.playFallback("primary_music");return;}if(!this.station){await this.playFallback("primary_music");return;}const audio=this.ensureAudio();const generation=++this.generation;audio.pause();audio.src=this.station.streamUrl;audio.volume=this.prefs.volume;this.status="connecting";this.telemetry.record("play_requested",{stationId:this.station.id,audio});this.notify();try {await audio.play();if(generation!==this.generation||!this.inVehicle||this.paused||this.hidden){audio.pause();return;}this.status="playing";this.notify();}catch(error) {if(generation===this.generation){this.status="error";this.telemetry.record("play_rejected",{stationId:this.station?.id,errorName:error instanceof Error?error.name:"unknown",audio});this.notify();if(!(error instanceof Error&&error.name==="NotAllowedError"))void this.playFallback("stream_rejected");}} }
  private async playFallback(reason:string){
    if(!this.inVehicle||this.paused||this.hidden||!this.prefs.enabled||this.fallbackActive)return;
    const audio=this.ensureAudio();const generation=++this.generation;
    this.fallbackActive=true;audio.pause();audio.src=this.fallbackUrl;audio.loop=true;audio.volume=this.prefs.volume;
    this.status="connecting";this.telemetry.record("play_requested",{stationId:"fallback",reason,audio});this.notify();
    try{await audio.play();if(generation!==this.generation||!this.inVehicle||this.paused||this.hidden){audio.pause();return;}this.status="playing";this.notify();}
    catch(error){if(generation===this.generation){this.status="error";this.telemetry.record("play_rejected",{stationId:"fallback",errorName:error instanceof Error?error.name:"unknown",audio});this.notify();}}
  }
  enterVehicle(){if(this.inVehicle)return;this.inVehicle=true;this.telemetry.record("vehicle_enter");void this.play();}
  exitVehicle(){if(!this.inVehicle)return;this.inVehicle=false;this.telemetry.record("vehicle_exit");this.stop();}
  setPaused(value:boolean){this.paused=value;this.syncFocus();}
  setHidden(value:boolean){this.hidden=value;this.syncFocus();}
  private syncFocus(){
    if(this.hidden||this.paused){this.audio?.pause();return;}
    if(this.musicPaused||!this.inVehicle||!this.prefs.enabled)return;
    if(this.audio?.src)void this.audio.play().catch(()=>{this.status="error";this.notify();});
    else void this.play();
  }
  setEnabled(value:boolean){this.prefs.enabled=value;this.persist();if(!value)this.stop();else void this.play();}
  setVolume(value:number){this.prefs.volume=Math.max(0,Math.min(1,value));if(this.audio)this.audio.volume=this.prefs.volume;this.persist();}
  dispose(){this.stop();this.listeners.clear();this.audio=null;}
}
