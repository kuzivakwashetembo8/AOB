import bankUrl from "./weather.mp3?inline";
import type { AtmosphereRender022 } from "../atmosphere/nh022-atmosphere-model";
import type { FootSurface } from "./character/character-audio-001";
import type { VehicleAudioTelemetry021 } from "./vehicle/vehicle-audio-model-021";

const unit = (n: number) => Math.max(0, Math.min(1, n));
export function weatherBlend(state: AtmosphereRender022) {
  const part = (name: string) =>
    (state.from.condition === name ? 1 - state.blend : 0) +
    (state.to.condition === name ? state.blend : 0);
  const storm = part("Thunderstorm");
  const rain = 0.72 * part("Rain") + storm;
  const cover = part("Overcast") + part("Rain") + storm;
  const t = state.cloudSeconds;
  const gust =
    0.5 + 0.28 * Math.sin(t * 0.52 + state.from.windX) + 0.22 * Math.sin(t * 0.19 + state.to.windZ);
  return { storm, rain, cover, wind: (0.028 + cover * 0.045 + storm * 0.08) * (0.48 + gust) };
}

// No visual puddle mesh exists. Use stable, metre-scale patches on exposed hard surfaces.
export function puddleAt(x: number, z: number, surface: FootSurface, wet: number) {
  if (wet < 0.22 || !["asphalt", "concrete", "pavement"].includes(surface)) return false;
  const a = Math.floor(x / 1.65),
    b = Math.floor(z / 1.65);
  const n = Math.sin(a * 31.73 + b * 43.27 + 3.4) * 43758.5453;
  return n - Math.floor(n) < wet * 0.38;
}

export function sprayLevel(
  cars: readonly VehicleAudioTelemetry021[],
  ear: { x: number; z: number },
) {
  let level = 0;
  for (const car of cars) {
    if (car.parked && !car.isPlayer) continue;
    const d2 = (car.x - ear.x) ** 2 + (car.z - ear.z) ** 2;
    if (!car.isPlayer && d2 > 900) continue;
    const speed = unit((Math.abs(car.signedSpeedMps) - 0.65) / 9);
    const road = car.front === "grass" && car.rear === "grass" ? 0.18 : 1;
    level = Math.max(level, speed * road * (car.isPlayer ? 1 : 1 / (1 + d2 / 48)));
  }
  return level;
}

export class WeatherAudio {
  private bank?: AudioBuffer;
  private loops: AudioBufferSourceNode[] = [];
  private channels: GainNode[] = [];
  private shots = new Set<AudioBufferSourceNode>();
  private filter: BiquadFilterNode;
  private closed = false;
  private wet = 0;
  private inside = false;
  private riding = false;
  private time = 0;
  private nextThunder = 10;
  private pending = 0;
  private lastFlash = -100;
  private lastStep = -1;
  private lastSpray = 0;
  private lastMix = -1;
  constructor(
    private ctx: AudioContext,
    private bus: AudioNode,
  ) {
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.Q.value = -2;
    this.filter.connect(bus);
    void this.load().catch((e) => console.warn("Weather audio unavailable", e));
  }
  private async load() {
    const bytes = Uint8Array.from(atob(bankUrl.slice(bankUrl.indexOf(",") + 1)), (c) =>
      c.charCodeAt(0),
    );
    const bank = await new OfflineAudioContext(1, 1, 24000).decodeAudioData(bytes.buffer);
    if (this.closed) return;
    this.bank = bank;
    for (const [start, end] of [
      [0, 10],
      [10, 20],
      [20, 27],
      [27, 37],
    ] as const) {
      const gain = this.ctx.createGain(),
        source = this.ctx.createBufferSource();
      gain.gain.value = 0;
      source.buffer = bank;
      source.loop = true;
      source.loopStart = start;
      source.loopEnd = end;
      source.connect(gain).connect(start === 10 ? this.bus : this.filter);
      source.start(0, start);
      this.channels.push(gain);
      this.loops.push(source);
    }
  }
  private shot(offset: number, seconds: number, volume: number) {
    if (!this.bank || this.shots.size >= 4) return;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = this.bank;
    source.playbackRate.value = 0.89 + Math.random() * 0.18;
    gain.gain.value = volume;
    source.connect(gain).connect(this.filter);
    this.shots.add(source);
    source.onended = () => {
      this.shots.delete(source);
      source.disconnect();
      gain.disconnect();
    };
    source.start(0, offset, seconds);
  }
  update(state: AtmosphereRender022, flash: number, inside: boolean, riding: boolean, dt: number) {
    this.inside = inside;
    this.riding = riding;
    if (!this.bank) return;
    this.time += dt;
    // A multi-frame lightning pulse produces a single clap. Existing visuals only flash at night.
    if (flash > 0 && this.time - this.lastFlash > 5) {
      this.lastFlash = this.time;
      this.pending = this.time + 1 + Math.random() * 1.7;
    }
    if (this.time - this.lastMix < 0.1) return;
    const delta = Math.min(0.3, this.time - this.lastMix);
    this.lastMix = this.time;
    const { storm, rain, wind, cover } = weatherBlend(state);
    this.wet = Math.max(rain, this.wet - (state.frozen ? 0 : delta / 28));
    const t = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(inside ? 790 : riding ? 1850 : 16000, t, 0.15);
    const air = inside ? 0.2 : riding ? 0.35 : 1;
    const mix = [
      rain * 0.21 * air,
      riding ? rain * 0.23 : 0,
      this.lastSpray * this.wet * (inside ? 0.025 : riding ? 0.095 : 0.16),
      wind * air,
    ];
    this.channels.forEach((g, i) => g.gain.setTargetAtTime(mix[i]!, t, i === 2 ? 0.15 : 0.42));
    this.loops[3]!.playbackRate.setTargetAtTime(0.8 + 0.18 * cover + wind, t, 0.52);
    if (storm < 0.35 || state.frozen) {
      this.pending = 0;
      this.nextThunder = this.time + 9;
    } else if (
      (this.pending && this.time >= this.pending) ||
      (!this.pending && this.time >= this.nextThunder)
    ) {
      this.shot(37, 7.96, (this.pending ? 0.5 : 0.32) * storm * (inside ? 0.48 : riding ? 0.7 : 1));
      this.pending = 0;
      this.nextThunder = this.time + 16 + Math.random() * 17;
    }
  }
  traffic(cars: readonly VehicleAudioTelemetry021[], ear: { x: number; z: number }) {
    this.lastSpray = this.wet > 0 ? sprayLevel(cars, ear) : 0;
  }
  step(p: { x: number; z: number }, surface: FootSurface, fast: boolean) {
    if (
      this.inside ||
      this.riding ||
      this.time - this.lastStep < 0.21 ||
      !puddleAt(p.x, p.z, surface, this.wet)
    )
      return;
    this.lastStep = this.time;
    this.shot(45, 0.88, (fast ? 0.24 : 0.15) * this.wet);
  }
  clear() {
    for (const source of this.shots) source.stop();
    this.shots.clear();
    this.pending = 0;
  }
  dispose() {
    this.closed = true;
    this.clear();
    for (const loop of this.loops) {
      loop.stop();
      loop.disconnect();
    }
    for (const gain of this.channels) gain.disconnect();
    this.filter.disconnect();
  }
}
