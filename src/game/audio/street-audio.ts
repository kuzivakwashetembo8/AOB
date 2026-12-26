import {interactionTake,type Gender} from "./interaction-voice";
import url from "./npc.mp3?inline";
import { takes } from "./npc-takes";
import type { Cue } from "../experiments/pedestrian-reactions";
import type { CharacterCue } from "./character/character-audio-001";
import type { ShoeSteps } from "./character/shoe-steps";

type Person = { gender?:Gender; id: string; appearanceId: number; x: number; z: number };
type Voice = { source: AudioBufferSourceNode; pan: PannerNode; priority: number };
const pick = () => (Math.random() < 0.5 ? 0 : 1);
function take(a: Person, cue: Exclude<Cue, "quiet">) {
  if(a.gender&&cue!=="fall")return interactionTake({gender:a.gender},cue);
  const start = (a.appearanceId % 5) * 8;
  switch (cue) {
    case "insult":
      return start === 32 ? 27 : start + 3;
    case "question":
      return start < 16 ? 4 : 36;
    case "greet":
      return start + (start === 16 ? 1 : 0);
    case "hello":
      return start + (start === 0 ? 0 : start === 16 ? 1 : pick());
    case "blocked":
      return start + 2 + pick();
    case "ask":
      return start + 4;
    case "reply":
      return start + 5;
    case "alarm":
      return Math.random() < 0.4 ? start + 6 : 40 + pick() * 2 + pick();
    case "pain":
      return start + 7;
    case "fall":
      return 44;
  }
}

export class StreetAudio {
  private bank?: AudioBuffer;
  private pending = new Map<string,{person:Person;y:number;expires:number;delay:number}>();
  private voices = new Map<string, Voice>();
  private feet: PannerNode[] = [];
  private next = 0;
  constructor(
    private ctx: AudioContext,
    private bus: AudioNode,
  ) {
    const data = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
    void ctx
      .decodeAudioData(data.buffer)
      .then((b) => {
        this.bank = b;
        for(const cue of this.pending.values())
          if(performance.now()<cue.expires)this.play(cue.person,cue.y,"greet",cue.delay);
        this.pending.clear();
      })
      .catch((e) => console.warn("NPC audio unavailable", e));
  }
  private panner() {
    const p = this.ctx.createPanner();
    p.panningModel = "equalpower";
    p.refDistance = 4;
    p.connect(this.bus);
    return p;
  }
  private position(p: PannerNode, a: Person, y: number) {
    p.positionX.value = a.x;
    p.positionY.value = y;
    p.positionZ.value = a.z;
  }
  follow(people: Person[], ground: (x: number, z: number) => number) {
    for (const [id, v] of this.voices) {
      const a = people.find((p) => p.id === id);
      if(id==="controlled-speaker")continue;
      if (!a) this.stop(id);
      else this.position(v.pan, a, ground(a.x, a.z) + (v.priority === 2 ? 0.15 : 1.45));
    }
  }
  step(shoes: ShoeSteps, a: Person, y: number, cue: CharacterCue) {
    const i = this.next++ % 4;
    const pan = (this.feet[i] ??= this.panner());
    this.position(pan, a, y);
    shoes.play(this.ctx, pan, cue, 0.075);
  }
  play(a: Person, y: number, cue: Cue,delay=0) {
    if (!this.bank) {
      if (cue === "greet") this.pending.set(a.id,{person:a,y,delay,expires:performance.now()+1200});
      else this.pending.delete(a.id);
      return;
    }
    this.stop(a.id);
    if (cue === "quiet") return;
    const priority =
      cue === "pain"
        ? 3
        : cue === "fall"
          ? 2
          : ["greet", "insult", "question", "alarm"].includes(cue)
            ? 1
            : 0;
    if (this.voices.size >= 3) {
      const free = [...this.voices].find(([, v]) => v.priority < priority);
      if (!free) return;
      this.stop(free[0]);
    }
    const index=take(a,cue);
    if(index===null)return;
    const [offset,duration]=takes[index]!;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain(),
      pan = this.panner();
    this.position(pan, a, y + (cue === "fall" ? 0.15 : 1.45));
    gain.gain.value = priority ? 0.62 : cue === "ask" || cue === "reply" ? 0.33 : 0.48;
    source.buffer = this.bank;
    source.playbackRate.value = 0.96 + 0.02 * (a.appearanceId % 6);
    source.connect(gain);
    gain.connect(pan);
    this.voices.set(a.id, { source, pan, priority });
    source.onended = () => {
      if (this.voices.get(a.id)?.source === source) this.voices.delete(a.id);
      source.disconnect();
      gain.disconnect();
      pan.disconnect();
    };
    source.start(this.ctx.currentTime+delay, offset, duration);
  }
  private stop(id: string) {
    const voice = this.voices.get(id);
    if (voice) {
      voice.source.stop();
      this.voices.delete(id);
    }
  }
  clear() {
    this.pending.clear();
    for (const id of this.voices.keys()) this.stop(id);
    for (const p of this.feet) p.disconnect();
    this.feet = [];
  }
}
