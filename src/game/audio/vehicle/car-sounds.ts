import carAudio from "./car-sounds.wav?inline";
import type { AcousticState021 } from "./vehicle-audio-model-021";

// Mono PCM frame offsets. See /vehicle-audio-credits.txt. Each engine loop
// contains a whole number of firing cycles with its seam crossfaded offline.
const rate = 24000;
export const engineLoops = [
  { start: 0, end: 17360/rate, hz: 42.86 },
  { start: 17360/rate, end: 30400/rate, hz: 64.42 },
  { start: 30400/rate, end: 42080/rate, hz: 76.03 },
] as const;
export const crashOffset = 42080/rate;

export async function decodeCarSounds(ctx: AudioContext) {
  const raw = atob(carAudio.slice(carAudio.indexOf(",")+1));
  return ctx.decodeAudioData(Uint8Array.from(raw, c => c.charCodeAt(0)).buffer);
}

const unit = (x: number) => Math.max(0, Math.min(1, x));

export function engineMix({rpm, load, speedMps}: AcousticState021) {
  // A held pedal at the speed limiter settles into a cruise.
  const effort = unit((load-.11)/.82) * (1-.78*unit((speedMps-9.6)/.8));
  const moving = unit((rpm-900)/1200);
  const power = moving * unit(.84*effort + .24*unit((rpm-2600)/1700));
  const coast = Math.sqrt(1-power);
  return {
    hz: 39 + (rpm-850)*.016 + 5*effort,
    gains: [Math.sqrt(1-moving)*coast, Math.sqrt(moving)*coast, Math.sqrt(power)],
    volume: .38 + .18*moving + .34*effort,
    cutoff: 1150 + 1200*moving + 3400*effort,
  };
}
