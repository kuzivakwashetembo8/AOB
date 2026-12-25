import { useEffect, useState } from "react";
import { readHistory, type ResourceHistory } from "@/game/performance/resource-history";

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function Timing({ timing }: { timing: ResourceHistory["timing"] }) {
  if (!timing || !Number.isFinite(timing.activeMs) || !Number.isFinite(timing.worstMs)) return null;
  const average = (ms: number | null) => (typeof ms === "number" ? ms.toFixed(1) + " ms" : "—");
  return (
    <>
      <dl className="rd-timing">
        <div>
          <dt>Active play</dt>
          <dd>{clock(Math.floor(timing.activeMs / 1000))}</dd>
        </div>
        <div>
          <dt>Minute 1 average</dt>
          <dd>{average(timing.firstMs)}</dd>
        </div>
        <div>
          <dt>{timing.minutes >= 2 ? "Minute " + timing.minutes + " average" : "Later average"}</dt>
          <dd>{timing.minutes >= 2 ? average(timing.latestMs) : "—"}</dd>
        </div>
        <div>
          <dt>Frames over 100 ms</dt>
          <dd>{timing.over100}</dd>
        </div>
        <div>
          <dt>Longest frame</dt>
          <dd>
            {Math.round(timing.worstMs)} ms at {clock(timing.worstAt)}
          </dd>
        </div>
      </dl>
      <p>
        Lower frame times mean smoother play. Compare the first and latest full minutes on the same
        route. The longest frame covers the whole session.
      </p>
    </>
  );
}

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
          <Timing timing={run.timing} />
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
