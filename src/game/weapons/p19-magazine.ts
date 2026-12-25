export const P19_MAGAZINE_CAPACITY = 31;

export class WeaponMagazine {
  rounds:number;
  phase: "ready" | "fire" | "reload" = "ready";
  elapsed = 0;

  constructor(private readonly shotSeconds: number, private readonly reloadSeconds: number, private readonly capacity:number) {this.rounds=capacity;}

  get canFire() {
    return this.phase === "ready";
  }

  fire() {
    if (!this.canFire) return false;
    this.rounds--;
    this.phase = this.shotSeconds===0 && this.rounds>0 ? "ready" : "fire";
    return true;
  }

  advance(dt: number, cue?:(action:"remove"|"insert"|"rack")=>void) {
    if (this.phase === "ready") return;
    const prior=this.phase==="reload"?this.elapsed:-1;
    this.elapsed += Math.max(0, dt);
    if (this.phase === "fire" && this.elapsed >= this.shotSeconds) {
      this.elapsed -= this.shotSeconds;
      this.phase = this.rounds === 0 ? "reload" : "ready";
    }
    if(this.phase==="reload"){
      if(prior<0)cue?.("remove");
      if(prior<this.reloadSeconds*.5 && this.elapsed>=this.reloadSeconds*.5)cue?.("insert");
      if(prior<this.reloadSeconds*.82 && this.elapsed>=this.reloadSeconds*.82)cue?.("rack");
    }
    if (this.phase === "reload" && this.elapsed >= this.reloadSeconds) {
      this.rounds = this.capacity;
      this.phase = "ready";
    }
    if (this.phase === "ready") this.elapsed = 0;
  }
}

export class P19Magazine extends WeaponMagazine {
  constructor(shotSeconds:number,reloadSeconds:number){
    super(shotSeconds,reloadSeconds,P19_MAGAZINE_CAPACITY);
  }
}
