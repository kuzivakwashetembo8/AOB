import { it, expect, vi } from "vitest";
import { Observable, type Scene } from "@babylonjs/core";
import { resourceHistory, readHistory } from "@/game/performance/resource-history";

it("bounds samples, separates pauses, retains unfinished runs and cleans observers", () => {
  const lost = new Observable<void>(),
    removed = new Observable<void>();
  const scene = {
    onMeshRemovedObservable: removed,
    meshes: [],
    getEngine: () => ({
      onContextLostObservable: lost,
      getLoadedTexturesCache: () => [{ width: 2000, height: 1000 }],
    }),
  } as unknown as Scene;
  const start = () =>
    resourceHistory(
      scene,
      () => ({ x: 11, z: 12 }),
      () => ({ appearances: 2, evictions: 3 }),
    );
  localStorage.clear();
  vi.useFakeTimers();
  vi.stubGlobal("__GTD_RELEASE_ID__", "test");
  try {
    const h = start();
    removed.notifyObservers();
    for (let i = 0; i < 70; i++) h.frame(i * 5000);
    vi.runOnlyPendingTimers();
    const run = readHistory()!;
    expect(run.samples).toHaveLength(61);
    expect(run.samples[0]).toMatchObject({ seconds: 5, removed: 1, megapixels: 2 });
    expect(run.state).toBe("running");
    h.pause();
    h.frame(600000);
    h.frame(600020);
    h.pause();
    expect(readHistory()?.samples.at(-1)?.worstMs).toBe(20);
    lost.notifyObservers();
    h.dispose();
    expect(removed.hasObservers()).toBe(false);
    expect(lost.hasObservers()).toBe(false);
    const next = start();
    next.frame(0);
    next.frame(5010);
    next.dispose();
    expect(readHistory(true)?.state).toBe("context lost");
    expect(readHistory()?.state).toBe("closed");
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    localStorage.clear();
  }
});
