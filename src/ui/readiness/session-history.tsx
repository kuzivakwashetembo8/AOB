import { useEffect, useState } from "react";
import { readHistory, type ResourceHistory } from "@/game/performance/resource-history";

export function SessionHistory() {
  const [runs, setRuns] = useState<ResourceHistory[]>([]);
  useEffect(
    () => setRuns([readHistory(), readHistory(true)].filter((r): r is ResourceHistory => !!r)),
    [],
  );
  return (
    <details className="rd-session">
      <summary>
        Device history ·{" "}
        {runs.length
          ? runs.length === 1
            ? "Last session"
            : "Last two sessions"
          : "No samples yet"}
      </summary>
      <p>
        Play North Heights for at least five seconds on this device. Samples stay in this browser or
        app. An unfinished session can also mean the app was closed.
      </p>
      {runs.map((run) => (
        <section key={run.started}>
          <h3>
            {new Date(run.started).toLocaleString()} · {run.revision} ·{" "}
            {run.state === "running" ? "unfinished" : run.state}
          </h3>
          <div tabIndex={0} role="region" aria-label="Session resource samples">
            <table>
              <thead>
                <tr>
                  {[
                    "Time",
                    "X / Z",
                    "Avg ms",
                    "Worst ms",
                    "JS heap MB",
                    "Textures",
                    "Texture MP",
                    "Meshes",
                    "Removed",
                    "NPC models",
                    "Evicted",
                  ].map((t) => (
                    <th key={t}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {run.samples
                  .slice()
                  .reverse()
                  .map((s, i) => (
                    <tr key={i}>
                      <td>{s.seconds}s</td>
                      <td>
                        {s.x} / {s.z}
                      </td>
                      <td>{s.frameMs}</td>
                      <td>{s.worstMs}</td>
                      <td>{s.heapMB ?? "—"}</td>
                      <td>{s.textures}</td>
                      <td>{s.megapixels}</td>
                      <td>{s.meshes}</td>
                      <td>{s.removed}</td>
                      <td>{s.appearances}</td>
                      <td>{s.evictions}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {!!runs.length && (
        <p>
          Newest samples first. Times exclude pauses. Texture MP measures base image pixels. Heap
          size may be unavailable. Removed counts mesh removals from the scene, including temporary
          ones.
        </p>
      )}
    </details>
  );
}
