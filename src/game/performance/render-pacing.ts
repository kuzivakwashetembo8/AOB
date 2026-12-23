/** Keep a fractional render deadline across display refreshes (e.g. 90Hz → 60fps).
 * Reset after pauses, cap changes or hidden tabs; never render catch-up frames. */
export class RenderPacer {
  private deadline: number | null = null;
  private previous: number | null = null;
  private fps = Infinity;

  reset(): void {
    this.deadline = this.previous = null;
  }

  /** Elapsed seconds for the actual rendered frame, or null to skip this refresh. */
  next(now: number, fps: number): number | null {
    if (fps !== this.fps) {
      this.reset();
      this.fps = fps;
    }
    const period = Number.isFinite(fps) && fps > 0 ? 1000 / fps : 0;
    if (this.deadline !== null && period && now + .5 < this.deadline) return null;
    const dt = this.previous === null ? Math.min(.05, (period || 1000 / 60) / 1000)
      : Math.max(0, Math.min(.05, (now - this.previous) / 1000));
    this.previous = now;
    const deadline = this.deadline ?? now;
    this.deadline = period
      ? deadline + period * Math.max(1, Math.floor((now + .5 - deadline) / period) + 1)
      : now;
    return dt;
  }
}
