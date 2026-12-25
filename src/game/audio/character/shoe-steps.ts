import bankUrl from "./shoe-steps.wav?inline";
import type { CharacterCue } from "./character-audio-001";

// Attribution and edits in public/footstep-credits.txt. Three takes per
// surface family, each with a silent tail so adjacent takes cannot bleed.
const takeSeconds = .28;
const takes = 3;

export class ShoeSteps {
  private next = 0;

  constructor(private readonly bank: AudioBuffer) {}

  static async load(ctx: AudioContext) {
    // Vite inlines the bank for the offline shell. Decode once per mixer.
    const raw = atob(bankUrl.slice(bankUrl.indexOf(",") + 1));
    const bytes = Uint8Array.from(raw, ch => ch.charCodeAt(0));
    return new ShoeSteps(await ctx.decodeAudioData(bytes.buffer));
  }

  play(ctx: AudioContext, bus: AudioNode, cue: CharacterCue, level: number) {
    const soft = cue.surface === "grass";
    const index = (soft ? takes : 0) + this.next;
    this.next = (this.next + 1) % takes;

    const source = ctx.createBufferSource();
    const tone = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = this.bank;
    source.playbackRate.value = .96 + (cue.strength - .55) * .42 + cue.side * .018;
    tone.type = "lowpass";
    tone.Q.value = -.5;
    if(cue.surface==="metal"||cue.surface==="wood"){
      tone.type="peaking";
      tone.frequency.value=cue.surface==="metal"?2700:360;
      tone.Q.value=2.4;tone.gain.value=8;
    }else{
      tone.frequency.value = soft ? 3800 : cue.surface === "asphalt" ? 5200 :
      cue.surface === "pavement" ? 6500 : cue.surface==="concrete"?4400:7900;
    }
    gain.gain.value = level * cue.strength;
    source.connect(tone);
    tone.connect(gain);
    gain.connect(bus);
    source.onended = () => { source.disconnect(); tone.disconnect(); gain.disconnect(); };
    source.start(ctx.currentTime, index * takeSeconds, takeSeconds);
  }
}
