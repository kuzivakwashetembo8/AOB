import type {
  PedAgent001 as Person,
  NorthHeightsPedestrianSimulator001 as City,
} from "./north-heights-pedestrian-simulator-001";

type Point = { x: number; z: number };
export type Cue =
  | "hello"
  | "blocked"
  | "ask"
  | "reply"
  | "alarm"
  | "pain"
  | "fall"
  | "quiet"
  | "insult"
  | "question"
  | "greet";
export type Reaction = {
  pose?:
    "Death (fall backward)" | "Death (fall forward)" | "Wave" | "Talk" | "Punch" | "Hit reaction" | undefined;
  response?: "counter" | "insult" | "question" | "flee";
  contact?: number;
  remaining: number;
  panic: number;
  cooldown: number;
  alarm: number;
  reply: number;
  walkingWave?:boolean;
  facing?: number | undefined;
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
function state(a: Person) {
  return (a.reaction ??= { remaining: 0, panic: 0, cooldown: 0, alarm: 0, reply: 0 } as Reaction);
}
export function grounded(a: Person) {
  return a.reaction?.pose === "Death (fall backward)" || a.reaction?.pose === "Death (fall forward)";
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

// The same line-of-sight check gates the prompt, a tap, and both sides of a punch.
export function streetTarget(
  people: Person[],
  player: Point,
  clear: (a: Person) => boolean,
  heading?: number,
) {
  let best: Person | undefined;
  let reach = heading === undefined ? 3.2 : 1.65;
  for (const a of people) {
    if (a.state === "inside" || grounded(a)) continue;
    const d = distance(player, a);
    if (d > reach) continue;
    if (heading === undefined) {
      if (a.state === "cross" || a.reaction?.panic || a.reaction?.pose) continue;
    } else if (
      (a.x - player.x) * Math.sin(heading) + (a.z - player.z) * Math.cos(heading) <
      0.65 * d
    )
      continue;
    if (clear(a)) {
      best = a;
      reach = d;
    }
  }
  return best;
}

export function waveInMotion(a:Person,player:Point|null){
  if(a.state==="wait"||a.state==="inside")return false;
  if(!player)return true;
  const dx=player.x-a.x,dz=player.z-a.z;
  const forward=dx*Math.sin(a.heading)+dz*Math.cos(a.heading);
  const across=dx*Math.cos(a.heading)-dz*Math.sin(a.heading);
  return Math.hypot(dx,dz)>1.5&&!(forward>0&&forward<2.6&&Math.abs(across)<.65);
}
function wave(a:Person,r:Reaction,player:Point|null){
  r.walkingWave=waveInMotion(a,player);
  r.facing=r.walkingWave||!player?undefined:Math.atan2(player.x-a.x,player.z-a.z);
}
export class StreetReactions {
  private quiet = 0;
  private chat = 3;
  constructor(
    private sound: (a: Person, cue: Cue) => void,
    private random = Math.random,
  ) {}

  greet(a: Person, player: Point) {
    const r = state(a);
    r.facing = Math.atan2(player.x - a.x, player.z - a.z);
    r.pose = "Wave";
    wave(a,r,player);
    r.remaining = 1.6;
    r.cooldown = 18;
    this.quiet = 2;
    this.sound(a, "greet");
  }

  punch(city: City, a: Person, player: Point) {
    if (grounded(a)) return;
    const r = state(a);
    if (!r.panic) escape(city, a, player);
    r.response = r.panic
      ? "flee"
      : (["counter", "insult", "question", "flee"] as const)[Math.floor(this.random() * 4)]!;
    r.facing = Math.atan2(player.x - a.x, player.z - a.z);
    r.reply = r.alarm = r.panic = 0;
    delete r.contact;
    r.pose = "Hit reaction";
    r.remaining = 0.45;
    r.cooldown = 20;
    this.quiet = 3;
    this.sound(a, "pain");
  }

  danger(city: City, people: Person[], source: Point, victim?: string, radius = 34) {
    this.quiet = 6;
    for (const a of people) {
      const hit = a.id === victim;
      if (grounded(a) || (!hit && distance(a, source) > radius)) continue;
      const r = state(a);
      if (!r.panic) {
        if (!hit) escape(city, a, source);
        this.sound(a, "quiet");
        r.alarm = 0.05 + this.random() * 0.55;
      }
      delete r.response;
      delete r.contact;
      r.pose = undefined;
      r.facing = undefined;
      r.reply = 0;
      r.panic = 6 + this.random() * 3;
      if (hit) {
        r.alarm = 0;
        const front = (source.x-a.x)*Math.sin(a.heading)+(source.z-a.z)*Math.cos(a.heading);
        r.pose = front >= 0 ? "Death (fall backward)" : "Death (fall forward)";
        r.remaining = 60 + (front >= 0 ? 1.8 : 1.7);
        r.panic = 0;
        this.sound(a, "pain");
      }
    }
  }

  tick(
    people: Person[],
    player: Point | null,
    dt: number,
    clear: (a: Person) => boolean = () => true,
    strike?: (a: Person) => void,
  ) {
    this.quiet -= dt;
    this.chat -= dt;
    for (const a of people) {
      const r = state(a);
      r.cooldown -= dt;
      if (r.contact !== undefined && (r.contact -= dt) <= 0) {
        delete r.contact;
        if (
          player &&
          distance(player, a) <= 1.75 &&
          clear(a) &&
          (player.x - a.x) * Math.sin(r.facing ?? a.heading) +
            (player.z - a.z) * Math.cos(r.facing ?? a.heading) >
            0
        )
          strike?.(a);
      }
      if (r.alarm > 0 && (r.alarm -= dt) <= 0) this.sound(a, "alarm");
      if (r.reply > 0 && (r.reply -= dt) <= 0) this.sound(a, "reply");
      if (r.pose) {
        if(r.pose==="Wave")wave(a,r,player);
        r.remaining -= dt;
        if (grounded(a) && r.remaining <= 60.55 && r.remaining + dt > 60.55)
          this.sound(a, "fall");
        if (r.remaining <= 0) {
          if (r.pose === "Hit reaction" && r.response) {
            const answer = r.response;
            delete r.response;
            if (answer === "flee" || !player || distance(player, a) > 3.2 || !clear(a)) {
              r.pose = undefined;
              r.facing = undefined;
              r.panic = 7;
              this.sound(a, "alarm");
            } else {
              r.facing = Math.atan2(player.x - a.x, player.z - a.z);
              if (answer === "counter" && distance(player, a) <= 1.75) {
                r.pose = "Punch";
                r.remaining = 0.65;
                r.contact = 0.25;
              } else {
                r.pose = "Talk";
                r.remaining = 1.65;
                this.sound(a, answer === "question" ? "question" : "insult");
              }
            }
          } else if (grounded(a)) {
            a.state = "inside"; // standard block removal, never resume this route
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
      if(r.pose==="Wave")wave(a,r,b);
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
      if (d <= 1.5 && forward > d * 0.65 && r.cooldown < 12 && clear(a)) {
        speak(a, player, "blocked");
        this.quiet = 3;
        return;
      }
      if (d < 4 && d > 1.6 && forward > 0 && r.cooldown <= 0 && clear(a)) {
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
