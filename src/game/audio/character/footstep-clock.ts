import type { AnimationGroup } from "@babylonjs/core";

// Left and right plant phases measured from ankle descent and forward reach
// in Reese (1).glb and ual.glb. Recheck these when replacing the leg clips.
const plants = {
  walk: [.53, .03],
  run: [.69, .21],
  rifleWalk: [.01, .51],
  rifleRun: [.90, .40],
  rifleSprint: [.91, .41],
  crouch: [.06, .56],
  ualWalk: [0, .50],
  ualSprint: [.98, .48],
} as const;

type Playback = Pick<AnimationGroup, "isPlaying" | "getCurrentFrame" | "to">;

export class FootstepClock {
  private clip: Playback | null = null;
  private phase = 0;

  reset() {
    this.clip = null;
    return null;
  }

  sample(clip: Playback, gait: keyof typeof plants, legEnd = clip.to) {
    if (!clip.isPlaying || !(legEnd > 0)) return this.reset();
    const phase = (clip.getCurrentFrame() / legEnd) % 1;
    const previous = this.phase;
    this.phase = phase;
    if (clip !== this.clip) {
      this.clip = clip;
      return null;
    }
    // Sample (previous, phase] across the loop seam. A delayed frame can
    // cross both feet, in which case only sound the more recent contact.
    const [left, right] = plants[gait];
    const start = phase < previous ? previous - 1 : previous;
    const lastLeft = left > phase ? left - 1 : left;
    const lastRight = right > phase ? right - 1 : right;
    if (Math.max(lastLeft, lastRight) <= start) return null;
    return lastLeft > lastRight ? -1 : 1;
  }
}
