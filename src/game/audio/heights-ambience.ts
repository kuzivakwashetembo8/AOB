import url from "./heights.mp3?inline";
import type { NorthHeightsGenerated } from "../experiments/north-heights-reconstruction-001";
import { northHeightsPedestrianZebra001 } from "../experiments/north-heights-pedestrian-crossings-001";
import { NORTH_HEIGHTS_COORDS } from "../world-generation/north-heights-location-009";

type MapData = Pick<NorthHeightsGenerated, "lotSpecs" | "treeLocations" | "parkingLots">;
type Point = { x: number; z: number };
const unit = (x: number) => Math.min(1, Math.max(0, x));
const origin = NORTH_HEIGHTS_COORDS[0]!;
const spacing = NORTH_HEIGHTS_COORDS[1]! - origin;

// Use existing world positions. No audio meshes or per-tree Web Audio nodes.
export function districtMix(
  map: MapData,
  p: Point,
  height: number,
  hour: number,
  indoors: boolean,
  sky = { cover: 0, rain: 0 },
) {
  const ix = Math.round((p.x - origin) / spacing),
    iz = Math.round((p.z - origin) / spacing);
  const dx = p.x - (origin + ix * spacing),
    dz = p.z - (origin + iz * spacing);
  const junction = unit(1 - Math.hypot(dx, dz) / 23);
  const zebra = northHeightsPedestrianZebra001(ix, iz)
    ? unit(
        1 -
          Math.min(
            Math.hypot(dx - 9.55, Math.max(0, Math.abs(dz) - 6)),
            Math.hypot(dz - 9.55, Math.max(0, Math.abs(dx) - 6)),
          ) /
            8,
      )
    : 0;
  let home = 0,
    shops = 0,
    tree = 0,
    parking = 0;
  for (const lot of map.lotSpecs) {
    const x = Math.max(0, Math.abs(lot.position.x - p.x) - (lot.overrides?.width ?? 0) / 2);
    const z = Math.max(0, Math.abs(lot.position.z - p.z) - (lot.overrides?.depth ?? 0) / 2);
    if (x > 30 || z > 30) continue;
    const weight = unit(1 - Math.hypot(x, z) / 30);
    if (lot.archetype === "residential") home = Math.max(home, weight);
    else shops = Math.max(shops, weight);
  }
  for (const t of map.treeLocations) {
    const d2 = (t.x - p.x) ** 2 + (t.z - p.z) ** 2;
    if (d2 < 225) tree = Math.max(tree, 1 - Math.sqrt(d2) / 15);
  }
  for (const lot of map.parkingLots) {
    const edge = Math.max(
      Math.abs(p.x - lot.x) - lot.width / 2,
      Math.abs(p.z - lot.z) - lot.depth / 2,
    );
    parking = Math.max(parking, unit(1 - edge / 5));
  }
  const night = unit(Math.max(7 - hour, hour - 18) / 2);
  const high = unit((height - 5) / 19);
  const street = (1 - high * 0.91) * (indoors ? 0.15 : 1);
  return {
    // Mono bank order: distant traffic, shopping district, foliage, crickets, garden.
    levels: [
      (0.095 + 0.12 * junction - 0.032 * home) *
        (1 - 0.55 * night) *
        (indoors ? 0.18 : 1) *
        (1 - high * 0.45),
      0.105 * shops * (1 - 0.88 * night) * street * (1 - sky.rain * 0.6),
      0.095 * tree * street * (1 + sky.cover * 0.32),
      (0.02 + 0.07 * Math.max(home, tree)) * night * street * (1 - sky.rain * 0.85),
      0.042 *
        Math.max(home, 0.25 * tree) *
        (1 - night) *
        street *
        (1 - sky.cover * 0.55) *
        (1 - sky.rain),
    ],
    crossing: zebra * street * (1 - night * 0.7),
    wind: indoors ? 0 : high,
    echo: parking * street,
  };
}

type Mix = ReturnType<typeof districtMix>;
export class HeightsAmbience {
  private channels: GainNode[] = [];
  private loops: AudioBufferSourceNode[] = [];
  private wind: GainNode;
  private filter: BiquadFilterNode;
  private reflection: GainNode;
  private delay: DelayNode;
  private nextTick = 0;
  private closed = false;
  constructor(
    private ctx: AudioContext,
    private street: AudioNode,
    private player: AudioNode,
    master: AudioNode,
    noise: AudioBuffer,
  ) {
    this.delay = ctx.createDelay(0.3);
    this.delay.delayTime.value = 0.112;
    this.reflection = ctx.createGain();
    this.reflection.gain.value = 0;
    player.connect(this.delay);
    street.connect(this.delay);
    this.delay.connect(this.reflection).connect(master);
    this.filter = ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 390;
    this.filter.Q.value = -3;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    this.filter.connect(this.wind).connect(street);
    const air = ctx.createBufferSource();
    air.buffer = noise;
    air.loop = true;
    air.connect(this.filter);
    air.start();
    this.loops.push(air);
    void this.load().catch((e) => console.warn("District ambience unavailable", e));
  }
  private async load() {
    // Decode once at the bank's native sample rate, even on 48 kHz devices.
    const bytes = Uint8Array.from(atob(url.slice(url.indexOf(",") + 1)), (c) => c.charCodeAt(0));
    const decoder = new OfflineAudioContext(1, 1, 24000);
    const bank = await decoder.decodeAudioData(bytes.buffer);
    if (this.closed) return;
    for (let i = 0; i < 5; i++) {
      const gain = this.ctx.createGain();
      gain.gain.value = 0;
      const source = this.ctx.createBufferSource();
      source.buffer = bank;
      source.loop = true;
      source.loopStart = i * 12;
      source.loopEnd = (i + 1) * 12;
      source.playbackRate.value = [0.96, 1, 0.93, 1.03, 0.98][i]!;
      source.connect(gain).connect(this.street);
      source.start(0, source.loopStart + Math.random() * 10);
      this.channels.push(gain);
      this.loops.push(source);
    }
  }
  update(m: Mix) {
    const now = this.ctx.currentTime;
    this.channels.forEach((g, i) => g.gain.setTargetAtTime(m.levels[i]!, now, 0.72));
    const gust = 0.5 + 0.28 * Math.sin(now * 0.77) + 0.2 * Math.sin(now * 1.32);
    this.wind.gain.setTargetAtTime(m.wind * (0.14 + 0.15 * gust), now, 0.65);
    this.filter.frequency.setTargetAtTime(240 + 320 * gust, now, 0.8);
    this.reflection.gain.setTargetAtTime(0.14 * m.echo, now, 0.25);
    if (m.crossing > 0.08 && now >= this.nextTick) {
      this.nextTick = now + 1.35;
      const tick = this.ctx.createOscillator(),
        g = this.ctx.createGain();
      tick.frequency.value = 875;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(m.crossing * 0.029, now + 0.006);
      g.gain.exponentialRampToValueAtTime(0.00001, now + 0.075);
      tick.connect(g).connect(this.street);
      tick.onended = () => {
        tick.disconnect();
        g.disconnect();
      };
      tick.start();
      tick.stop(now + 0.08);
    }
  }
  dispose() {
    this.closed = true;
    for (const loop of this.loops) {
      loop.stop();
      loop.disconnect();
    }
    for (const channel of this.channels) channel.disconnect();
    this.player.disconnect(this.delay);
    this.street.disconnect(this.delay);
    this.wind.disconnect();
    this.filter.disconnect();
    this.delay.disconnect();
    this.reflection.disconnect();
  }
}
