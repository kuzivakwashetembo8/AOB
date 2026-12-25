import type { Scene } from "@babylonjs/core";
declare const __GTD_RELEASE_ID__: string;
const key = "aob.nh.resources.v1";
const previous = key + ".previous";
type Point = { x: number; z: number };
export type ResourceSample = {
  seconds: number;
  x: number;
  z: number;
  frameMs: number;
  worstMs: number;
  heapMB: number | null;
  textures: number;
  megapixels: number;
  meshes: number;
  removed: number;
  appearances: number;
  evictions: number;
};
export type ResourceHistory = {
  revision: string;
  started: number;
  state: "running" | "paused" | "closed" | "context lost";
  samples: ResourceSample[];
  // Optional so sessions from earlier APKs remain readable.
  timing?: {
    activeMs: number;
    firstMs: number | null;
    latestMs: number | null;
    minutes: number;
    worstMs: number;
    worstAt: number;
    over100: number;
  };
};
export function readHistory(older = false): ResourceHistory | null {
  try {
    const data = JSON.parse(localStorage.getItem(older ? previous : key) ?? "null");
    if (
      !data ||
      typeof data.started !== "number" ||
      typeof data.revision !== "string" ||
      typeof data.state !== "string" ||
      !Array.isArray(data.samples) ||
      !data.samples.length ||
      !data.samples.every(
        (s: ResourceSample) =>
          s && Object.values(s).every((v) => v === null || typeof v === "number"),
      )
    )
      return null;
    return data;
  } catch {
    return null;
  }
}

// Sample only finished gameplay frames. Avoid any synchronous GPU readback.
// Keep the first sample for comparison, plus a rolling five minutes.
export function resourceHistory(
  scene: Scene,
  point: () => Point,
  population: () => { appearances: number; evictions: number },
) {
  const engine = scene.getEngine();
  const timing: NonNullable<ResourceHistory["timing"]> = {
    activeMs: 0,
    firstMs: null,
    latestMs: null,
    minutes: 0,
    worstMs: 0,
    worstAt: 0,
    over100: 0,
  };
  let minuteFrames = 0,
    minuteStart = 0;
  const history: ResourceHistory = {
    timing,
    revision: __GTD_RELEASE_ID__.slice(0, 8),
    started: Date.now(),
    state: "running",
    samples: [],
  };
  let last: number | null = null,
    elapsed = 0,
    windowMs = 0,
    worst = 0,
    count = 0,
    removed = 0;
  let first = true,
    disabled = false,
    job: number | undefined;
  const removal = scene.onMeshRemovedObservable.add(() => {
    removed++;
  });
  function save() {
    if (job !== undefined) {
      clearTimeout(job);
      job = undefined;
    }
    if (disabled || !history.samples.length) return;
    try {
      if (first) {
        const old = readHistory();
        if (old) localStorage.setItem(previous, JSON.stringify(old));
        first = false;
      }
      localStorage.setItem(key, JSON.stringify(history));
    } catch {
      disabled = true;
    }
  }
  function record() {
    const textures = engine.getLoadedTexturesCache();
    const pos = point();
    const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
      ?.usedJSHeapSize;
    history.samples.push({
      seconds: Math.round(elapsed / 1000),
      x: Math.round(pos.x),
      z: Math.round(pos.z),
      frameMs: Math.round(windowMs / Math.max(count, 1)),
      worstMs: Math.round(worst),
      heapMB: heap === undefined ? null : Math.round(heap / 1e6),
      textures: textures.length,
      megapixels: Math.round(
        textures.reduce((n, t) => n + t.width * t.height * (t.isCube ? 6 : 1), 0) / 1e6,
      ),
      meshes: scene.meshes.length,
      removed,
      ...population(),
    });
    if (history.samples.length > 61) history.samples.splice(1, 1);
    windowMs = worst = count = 0;
  }
  function pause() {
    if (last === null) return;
    if (count) record();
    last = null;
    history.state = "paused";
    save();
  }
  const lost = engine.onContextLostObservable.add(() => {
    pause();
    history.state = "context lost";
    save();
  });
  return {
    frame(at: number) {
      if (disabled) return;
      if (last !== null) {
        const dt = at - last;
        elapsed += dt;
        // Accumulate directly from frames, including spikes between retained
        // samples. Fixed-size counters add no per-frame allocations or writes.
        timing.activeMs = Math.floor(elapsed);
        if (dt > 100) timing.over100++;
        if (dt > timing.worstMs) {
          timing.worstMs = dt;
          timing.worstAt = Math.floor(elapsed / 1000);
        }
        minuteFrames++;
        const minute = Math.floor(elapsed / 60000);
        if (minute > timing.minutes) {
          timing.latestMs = (elapsed - minuteStart) / minuteFrames;
          if (timing.firstMs === null) timing.firstMs = timing.latestMs;
          timing.minutes = minute;
          minuteFrames = 0;
          minuteStart = elapsed;
        }
        windowMs += dt;
        count++;
        worst = Math.max(worst, dt);
        if (windowMs >= 5000) {
          record();
          if (job === undefined) job = window.setTimeout(save, 0);
        }
      }
      last = at;
      history.state = "running";
    },
    pause,
    dispose() {
      if (history.state !== "context lost") {
        pause();
        history.state = "closed";
        save();
      }
      scene.onMeshRemovedObservable.remove(removal);
      engine.onContextLostObservable.remove(lost);
    },
  };
}
