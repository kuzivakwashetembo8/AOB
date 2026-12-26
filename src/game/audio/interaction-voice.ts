import type { Cue } from "../experiments/pedestrian-reactions";
import { takes } from "./npc-takes";
export type Gender = "male" | "female";
type Spoken = Exclude<Cue, "fall" | "quiet">;
// Eight measured cuts per voice. Never substitute a voice of another gender.
const banks = { male: [0, 8], female: [16, 24, 32] };
const line: Record<Spoken, number> = {
  greet: 0,
  hello: 1,
  blocked: 2,
  insult: 3,
  question: 4,
  ask: 4,
  reply: 5,
  alarm: 6,
  pain: 7,
};
export function interactionTake(speaker: { gender: Gender }, cue: Spoken, variant = 0) {
  const voices = banks[speaker.gender];
  const base = voices?.[variant % voices.length];
  const index = base === undefined ? -1 : base + line[cue];
  if (!takes[index]) {
    console.warn("Missing interaction recording", speaker.gender, cue);
    return null;
  }
  return index;
}
