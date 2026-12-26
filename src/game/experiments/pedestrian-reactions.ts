import type {
  PedAgent001 as Person,
  NorthHeightsPedestrianSimulator001 as City,
} from "./north-heights-pedestrian-simulator-001";

type Point = { x: number; z: number };
export type Cue = "hello" | "blocked" | "ask" | "reply" | "alarm" | "pain" | "fall" | "quiet";
export type Reaction = {
  pose?: "Knockdown" | "Get up (from back)" | "Wave" | "Talk" | undefined;
  remaining: number;
  panic: number;
  cooldown: number;
  alarm: number;
  reply: number;
  facing?: number | undefined;
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function state(a: Person) {
  return (a.reaction ??= { remaining: 0, panic: 0, cooldown: 0, alarm: 0, reply: 0 } as Reaction);
}
export function grounded(a: Person) {
  return a.reaction?.pose === "Knockdown" || a.reaction?.pose === "Get up (from back)";
}

// Reverse only along a valid path. Preserve lateral obstacle clearance and
// longitudinal progress so turning away never teleports someone off the pavement.
function escape(city: City, a: Person, source: Point) {
  const path = a.route,
    i = a.segment;
  const p = city.graph.nodes.get(path[i]!),
    q = city.graph.nodes.get(path[i + 1]!);
  if (!p || !q || (q.x - p.x) * (source.x - a.x) + (q.z - p.z) * (source.z - a.z) <= 0) return;
  const back = city.graph.links.get(q.id)?.find((e) => e.to === p.id);
  if (
    !back ||
    !path.slice(1, i + 1).every((id, j) => city.graph.links.get(id)?.some((e) => e.to === path[j]))
  )
    return;
  a.route = path.slice().reverse();
  a.segment = path.length - 2 - i;
  a.progress = Math.max(0, back.length - a.progress);
  a.avoidOffset *= -1;
  a.avoidTarget *= -1;
  a.destination = path[0]!;
}

export class StreetReactions {
  private quiet = 0;
  private chat = 3;
  constructor(
    private sound: (a: Person, cue: Cue) => void,
    private random = Math.random,
  ) {}

  danger(city: City, people: Person[], source: Point, victim?: string, radius = 34) {
    this.quiet = 6;
    for (const a of people) {
      const hit = a.id === victim;
      if (grounded(a) || (!hit && distance(a, source) > radius)) continue;
      const r = state(a);
      if (!r.panic) {
        escape(city, a, source);
        this.sound(a, "quiet");
        r.alarm = 0.05 + this.random() * 0.55;
      }
      r.pose = undefined;
      r.facing = undefined;
      r.reply = 0;
      r.panic = 6 + this.random() * 3;
      if (hit) {
        r.alarm = 0;
        r.pose = "Knockdown";
        r.remaining = 5.4;
        this.sound(a, "pain");
      }
    }
  }

  tick(people: Person[], player: Point | null, dt: number) {
    this.quiet -= dt;
    this.chat -= dt;
    for (const a of people) {
      const r = state(a);
      r.cooldown -= dt;
      if (r.alarm > 0 && (r.alarm -= dt) <= 0) this.sound(a, "alarm");
      if (r.reply > 0 && (r.reply -= dt) <= 0) this.sound(a, "reply");
      if (r.pose) {
        r.remaining -= dt;
        if (r.pose === "Knockdown" && r.remaining <= 4.2 && r.remaining + dt > 4.2)
          this.sound(a, "fall");
        if (r.remaining <= 0) {
          if (r.pose === "Knockdown") {
            r.pose = "Get up (from back)";
            r.remaining = 2.2;
          } else {
            r.pose = undefined;
            r.facing = undefined;
          }
        }
      } else r.panic = Math.max(0, r.panic - dt);
    }
    if (!player || this.quiet > 0) return;
    const available = (a: Person) => !a.reaction?.panic && !a.reaction?.pose && a.state !== "cross";
    const speak = (a: Person, b: Point, cue: Cue) => {
      const r = state(a);
      r.facing = Math.atan2(b.x - a.x, b.z - a.z);
      r.pose = cue === "hello" ? "Wave" : "Talk";
      r.remaining = cue === "ask" || cue === "reply" ? 3.4 : 1.6;
      r.cooldown = 18;
      if (cue === "reply") r.reply = 1.65;
      else this.sound(a, cue);
    };
    for (const a of people) {
      if (!available(a)) continue;
      const d = distance(a, player),
        r = state(a);
      const forward =
        (player.x - a.x) * Math.sin(a.heading) + (player.z - a.z) * Math.cos(a.heading);
      if (d < 1.55 && forward > d * 0.65 && r.cooldown < 12) {
        speak(a, player, "blocked");
        this.quiet = 3;
        return;
      }
      if (d < 4 && d > 1.6 && forward > 0 && r.cooldown <= 0) {
        r.cooldown = 18;
        if (this.random() < 0.45) {
          speak(a, player, "hello");
          this.quiet = 2;
          return;
        }
      }
      if (this.chat > 0 || d > 14 || r.cooldown > 0 || a.state !== "walk") continue;
      const b = people.find(
        (b) =>
          a !== b &&
          b.state === "walk" &&
          available(b) &&
          state(b).cooldown <= 0 &&
          b.appearanceId % 5 !== a.appearanceId % 5 &&
          distance(a, b) < 2.6,
      );
      if (b) {
        speak(a, b, "ask");
        speak(b, a, "reply");
        this.chat = 15;
        this.quiet = 4;
        return;
      }
    }
  }
}
