import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Clock3,
  Eye,
  Package,
  Circle,
  Activity,
  TriangleAlert,
} from "lucide-react";
import { useState } from "react";
import city from "@/assets/meridian-city.jpg";
import { Brand } from "@/ui/menus/shell";
import { pageHead } from "@/lib/page-head";
import {
  acceptance,
  duration,
  limit,
  progress,
  report,
  shipped,
  tasks,
} from "@/ui/readiness/checklist";
import { SessionHistory } from "@/ui/readiness/session-history";
import "@/ui/readiness/readiness.css";

export const Route = createFileRoute("/prod-readiness")({
  head: () =>
    pageHead(
      "Production readiness",
      "Track North Heights performance, visual quality and the Android export.",
    ),
  component: Readiness,
});
const gates = acceptance(report);
const items = [...tasks, ...gates, ...shipped];
const { done, total, percent } = progress(items);
const filters = ["All", "Remaining", "Complete"] as const;
const stats = [
  {
    icon: Clock3,
    title: "Android test target",
    value: duration + " min",
    note: report.crashed ? "Lagged and crashed" : gates[0]?.evidence ? "Passed" : "Test pending",
  },
  {
    icon: Eye,
    title: "Visual quality",
    value: "BMW flagged",
    note: report.qualityVerified ? "Baseline compared" : "Comparison pending",
  },
  {
    icon: Package,
    title: "APK size",
    value: (report.bytes / 1e6).toFixed(2) + " MB",
    note: "Target under " + limit / 1e6 + " MB",
  },
];
function Readiness() {
  const [filter, setFilter] = useState<(typeof filters)[number]>("All");
  const visible = items.filter(
    (item) => filter === "All" || (filter === "Complete") === !!item.evidence,
  );
  return (
    <main className="readiness">
      <div className="rd-hero">
        <img src={city} alt="" />
        <header>
          <Brand />
          <Link to="/">
            <ArrowLeft size={16} /> Back to launcher
          </Link>
        </header>
        <div className="rd-intro">
          <p className="rd-label">
            <Activity size={16} /> North Heights &nbsp; / &nbsp; Android
          </p>
          <h1>
            Production readiness<span>.</span>
          </h1>
          <div className="rd-meter">
            <div>
              <strong>{percent}%</strong>
              <span>
                {done} of {total} complete
              </span>
            </div>
            <div
              role="progressbar"
              aria-label="Production readiness"
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="rd-track"
            >
              {items.map((item, i) => (
                <i key={item.title} data-filled={i < done} />
              ))}
            </div>
          </div>
        </div>
      </div>
      <div className="rd-body">
        <section className="rd-stats" aria-label="Release targets">
          {stats.map(({ icon: Icon, title, value, note }, i) => (
            <div key={title}>
              <Icon size={23} strokeWidth={1.7} />
              <div>
                <h2>{title}</h2>
                <strong>{value}</strong>
                <p>{note}</p>
              </div>
              {i !== 1 && gates[i]?.evidence && <Check aria-label="Passed" size={18} />}
            </div>
          ))}
        </section>
        <aside className="rd-defect" aria-labelledby="bmw-issue">
          <TriangleAlert size={20} aria-hidden="true" />
          <div>
            <h2 id="bmw-issue">Open visual issue · BMW M4 Competition</h2>
            <p>
              The bonnet, grille and front bumper appear distorted at close range in both daylight
              and night driving. Repair deferred. The performance score does not clear this issue.
            </p>
          </div>
        </aside>
        {!gates[0]?.evidence && (
          <section className="rd-drive" aria-labelledby="drive-test">
            <h2 id="drive-test">Android road test · Build {report.revision}</h2>
            <p>
              Repeat a route for {duration} minutes of active play with traffic and pedestrians.
              Keep the same graphics settings. Watch for stalls, crashes or slowing over time.
            </p>
            <p>
              Return to the launcher and open Readiness on the phone. In Device history, compare Avg
              ms in the oldest and newest rows. Lower is faster. Pauses do not count.
            </p>
          </section>
        )}
        <SessionHistory />
        <div className="rd-toolbar">
          <h2>Optimization checklist</h2>
          <div role="group" aria-label="Filter checklist">
            {filters.map((f, i) => (
              <button
                type="button"
                key={f}
                onClick={() => setFilter(f)}
                aria-pressed={filter === f}
              >
                {f} <span>{[total, total - done, done][i]}</span>
              </button>
            ))}
          </div>
        </div>
        <ol aria-label="Optimization checklist">
          {visible.map((item) => (
            <li key={item.title}>
              <details>
                <summary>
                  {item.evidence ? (
                    <span className="rd-check">
                      <Check size={16} strokeWidth={3} />
                    </span>
                  ) : (
                    <Circle className="rd-empty" size={22} strokeWidth={1.6} />
                  )}
                  <span>
                    <b>{item.title}</b>
                    <small>{item.summary}</small>
                  </span>
                  <span className="rd-status" data-done={!!item.evidence}>
                    {item.evidence ? "Complete" : gates.includes(item) ? "Verification" : "To do"}
                  </span>
                  <ChevronDown size={18} className="rd-arrow" />
                </summary>
                <div className="rd-info">
                  <h3>How to verify</h3>
                  <p>{item.criteria}</p>
                  {item.evidence && (
                    <p>
                      <strong>Verified</strong> · {item.evidence}
                    </p>
                  )}
                </div>
              </details>
            </li>
          ))}
        </ol>
        {!visible.length && <p role="status">No checks in this view.</p>}
        <footer>
          <span>Measured Android build · {report.revision}</span>
          <span>Progress reflects verified changes in the project.</span>
        </footer>
      </div>
    </main>
  );
}
