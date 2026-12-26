type Point = { x: number; y: number; z: number };
type Opponent = Point & { id: string };

// Only consider the small patch around the player's own bearing. Prefer
// precision, using range to break ties within half a degree of the best aim.
export function intendedOpponent(
  origin: Point, forward: Point, opponents: readonly Opponent[],
  visible: (target: Opponent) => boolean,
) {
  const candidates = [];
  for (const target of opponents) {
    const x = target.x - origin.x, y = target.y - origin.y, z = target.z - origin.z;
    const range = Math.hypot(x, y, z);
    if (range < 0.1 || range > 100) continue;
    const cosine = (x * forward.x + y * forward.y + z * forward.z) / range;
    if (cosine < Math.cos(3.5 * Math.PI / 180)) continue;
    candidates.push({ target, range, angle: Math.acos(Math.min(1, cosine)) });
  }
  candidates.sort((a, b) => a.angle - b.angle);
  let best: typeof candidates[number] | undefined;
  let limit = Infinity;
  for (const candidate of candidates) {
    if (candidate.angle > limit) break;
    if (best && best.range <= candidate.range) continue;
    if (!visible(candidate.target)) continue;
    if (!best) limit = candidate.angle + Math.PI / 360;
    best = candidate;
  }
  return best?.target;
}

// A held burst must never pull the camera from one downed soldier to another.
export class AimAssist {
  private used = false;
  reset() { this.used = false; }
  acquire(enabled: boolean, dragging: boolean, directHit: boolean,
    select: () => Opponent | undefined) {
    if (!enabled || dragging || this.used) return;
    const target = directHit ? undefined : select();
    this.used = directHit || !!target;
    return target;
  }
}
