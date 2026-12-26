export type Point = { x: number; y: number; z: number };
export type Gun = "m4a1" | "mpx9" | "p19" | "vesper";
export type InvasionStatus = {
  phase: "loading" | "active" | "clear" | "error";
  kills: number;
  gun?: Gun;
};
export const quota = 100;
const exits = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;
const street = (v: number) => Math.round(v / 64) * 64;
const bound = (v: number) => Math.max(-325, Math.min(325, v));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
export interface District {
  ground: (x: number, z: number) => number;
  clear: (p: Point) => boolean;
  visible: (from: Point, to: Point) => boolean;
}
export interface Unit extends Point {
  id: string;
  slot: number;
  gun: Gun;
  air: number;
  hp: number;
  landing?: "front" | "back";
  fall: number;
  burst: number;
  aim: Point | null;
  cooldown: number;
  stride: number;
  flash: number;
  role: "guard" | "intercept" | "chase" | "flank";
}

// A slot owns one rig for the session. Falling units still occupy their slot.
export class Invasion {
  kills = 0;
  issued = 0;
  readonly units: Unit[] = [];
  private last: Point;
  private motion = 0;
  private heading = 0;
  private tick = 0;
  constructor(
    private world: District,
    start: Point,
    regular: Gun[],
    private fire: (unit: Unit, target: Point) => void,
    private landed?: (unit: Unit) => void,
  ) {
    this.last = { ...start };
    for (let slot = 0; slot < 6; slot++) {
      const unit: Unit = {
        ...start,
        slot,
        id: "ual-" + slot,
        gun: regular[slot - 2] ?? "vesper",
        air: slot === 4 ? 3 : 0,
        burst: 0,
        aim: null,
        hp: 0,
        fall: 0,
        cooldown: 0,
        stride: 0,
        flash: 0,
        role: "guard",
      };
      this.units.push(unit);
      this.deploy(unit, start);
    }
  }
  private deploy(u: Unit, p: Point, relocate = false) {
    if (!relocate && this.issued >= quota) return;
    const sector = u.slot < 4 ? u.slot : u.slot === 4 ? (this.heading + 2) % 4 : this.heading;
    for (let i = 0; i < 16; i++) {
      const [dx, dz] = exits[(sector + Math.floor(i / 4)) % 4]!;
      const range = (u.air ? 15 : 21) + ((i + this.issued) % 4) * 3;
      const side = (u.air ? 4 : 0) + (i % 2 ? -2 : 2) * (u.slot % 2 ? -1 : 1);
      const x = bound(dx ? p.x + dx * range : street(p.x) + side);
      const z = bound(dz ? p.z + dz * range : street(p.z) - side);
      const at = { x, z, y: this.world.ground(x, z) + 1.04 + u.air };
      if (
        distance(p, at) < 12 ||
        this.units.some((v) => v !== u && v.hp && distance(v, at) < 2) ||
        !this.world.clear(at)
      )
        continue;
      Object.assign(u, at, {
        hp: 1,
        fall: 0,
        stride: 0,
        flash: 0,
        burst: 0,
        aim: null,
        cooldown: 1.3 + u.slot * 0.31,
      });
      if (!relocate) this.issued++;
      return;
    }
    if (!relocate) u.fall = 0.4; // temporarily blocked by traffic
  }
  hit(id: string, gun: string) {
    const u = this.units.find((v) => v.id === id && v.hp > 0);
    if (!u || !["p19", "mpx9", "m4a1"].includes(gun)) return;
    u.hp = 0;
    // Scouts pitch forward. Mix collapses and knockbacks for frontal volleys.
    u.landing = u.air || (this.kills + u.slot) % 3 === 1 ? "front" : "back";
    this.kills++;
    u.fall = 2;
    u.flash = 0;
    u.stride = 0;
    return u;
  }
  update(dt: number, p: Point) {
    this.tick += Math.min(dt, 0.15);
    while (this.tick >= 0.05) {
      this.tick -= 0.05;
      this.step(p);
    }
  }
  private step(p: Point) {
    const vx = p.x - this.last.x,
      vz = p.z - this.last.z;
    if (Math.hypot(vx, vz) > 0.045) {
      this.motion = 0.8;
      this.heading = Math.abs(vx) > Math.abs(vz) ? (vx > 0 ? 1 : 3) : vz > 0 ? 0 : 2;
    } else this.motion -= 0.05;
    this.last = { ...p };
    const scout = this.units.find((v) => v.air && v.hp);
    const spotted = scout && this.world.visible(scout, p);
    const [hx, hz] = exits[this.heading]!;
    for (const u of this.units) {
      if (!u.hp) {
        u.fall = Math.max(0, u.fall - 0.05);
        u.y = Math.max(this.world.ground(u.x, u.z) + 0.91, u.y - (2 - u.fall) * 0.7);
        if (!u.fall && u.landing) {
          this.landed?.(u);
          delete u.landing;
        }
        if (!u.fall && this.issued < quota) this.deploy(u, p);
        continue;
      }
      const d = distance(u, p);
      if (d > 66) {
        this.deploy(u, p, true);
        continue;
      }
      const [dx, dz] = exits[u.slot % 4]!;
      const moving = this.motion > 0;
      u.role = u.air
        ? "chase"
        : u.slot === 5
          ? spotted && moving
            ? "intercept"
            : "chase"
          : !moving
            ? "guard"
            : u.slot === this.heading
              ? "intercept"
              : (u.slot + 2) % 4 === this.heading
                ? "chase"
                : "flank";
      const offset =
        u.role === "intercept"
          ? u.air
            ? 14
            : 10
          : u.role === "guard"
            ? 8
            : u.role === "flank"
              ? 5
              : 0;
      let x = p.x + offset * (u.role === "intercept" ? hx : dx);
      let z = p.z + offset * (u.role === "intercept" ? hz : dz);
      // Route around blocks via a shared street junction when sight is lost.
      const muzzle = { x: u.x, y: u.y + 0.14, z: u.z };
      const sight = this.world.visible(muzzle, p);
      if (d > 10 && !sight) {
        const ns = Math.abs(street(u.x) - u.x) < Math.abs(street(u.z) - u.z);
        x = ns ? street(u.x) : street(p.x);
        z = ns ? street(p.z) : street(u.z);
        if (Math.hypot(x - u.x, z - u.z) < 3) {
          x = street(p.x);
          z = street(p.z);
        }
        if (Math.hypot(x - u.x, z - u.z) < 3) {
          x = p.x;
          z = p.z;
        }
      }
      const len = Math.hypot(x - u.x, z - u.z);
      u.stride = 0;
      u.flash = Math.max(0, u.flash - 0.05);
      u.cooldown -= 0.05;
      if (!u.air && u.cooldown <= 0) {
        if (!u.burst && d < 48 && sight) {
          u.aim = { ...p };
          u.burst = u.gun === "p19" ? 2 : 3;
          u.cooldown = 0.32;
        } else if (u.burst && u.aim) {
          if (this.world.visible(muzzle, u.aim)) {
            this.fire(u, u.aim);
            u.flash = 0.1;
            u.burst--;
          } else u.burst = 0;
          u.cooldown = u.burst ? 0.18 : 1.45 + u.slot * 0.13;
          if (!u.burst) u.aim = null;
        }
      }
      if (len < 1 || d < (u.air ? 5 : 3) || u.flash > 0 || u.burst) continue;
      const speed = u.air ? 10 : 1.45;
      const angle = Math.atan2(x - u.x, z - u.z);
      for (const turn of [0, 1, -1, 1.55, -1.55]) {
        const a = angle + turn * (u.slot % 2 ? -1 : 1);
        const nx = bound(u.x + Math.sin(a) * speed * 0.05),
          nz = bound(u.z + Math.cos(a) * speed * 0.05);
        const at = { x: nx, z: nz, y: this.world.ground(nx, nz) + 1.04 + u.air };
        if (
          !this.world.clear(at) ||
          this.units.some((v) => v !== u && v.hp && v.air === u.air && distance(v, at) < 1.25)
        )
          continue;
        Object.assign(u, at);
        u.stride = speed;
        break;
      }
    }
  }
}
