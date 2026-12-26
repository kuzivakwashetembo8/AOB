import { useEffect, useState, type ReactNode } from "react";
import { Info, Pause } from "@/ui/hud/game-glyphs";
import { Button } from "@/components/ui/button";
import type { GameSnapshot, HudContext, InputMode } from "@/game/core/types";

function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return hour * 60 + minute;
}

export function GameHud({
  snapshot,
  context,
  mode,
  interaction,
  pause,
  showObjective,
  mapSlot,
  metadataSlot,
  setMeridianTime,
  setMeridianTimeScale,
  onInfo,
  informationOpen = false,
}: {
  snapshot: GameSnapshot;
  context: HudContext;
  mode: InputMode;
  interaction: string;
  pause: () => void;
  showObjective: boolean;
  mapSlot?: ReactNode;
  metadataSlot?: ReactNode;
  setMeridianTime: (minuteOfDay: number) => void;
  setMeridianTimeScale: (scale: number) => void;
  onInfo?: () => void;
  informationOpen?: boolean;
}) {
  const [timeControlsOpen, setTimeControlsOpen] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  useEffect(() => {
    if (timeControlsOpen) return;
    const timeout = window.setTimeout(() => setHeaderVisible(false), 3200);
    return () => window.clearTimeout(timeout);
  }, [headerVisible, timeControlsOpen]);
  const showHeat = snapshot.heat > 0;
  const showHealth = snapshot.health < 100;
  const showInteraction = interaction.trim().length > 0;

  return (
    <div className={`hud ${mode === "touch" ? "touch" : ""}`}>
      {mapSlot && <div className="gtd-map-always">{mapSlot}</div>}
      <Button type="button" variant="control" className="gtd-header-reveal"
        title="Game information" aria-label={onInfo ? (informationOpen ? "Close information" : "Open information") : (headerVisible ? "Hide game metadata" : "Show game metadata")}
        aria-expanded={onInfo ? informationOpen : headerVisible}
        onClick={() => { if (onInfo) { onInfo(); return; } setHeaderVisible(value => !value); setTimeControlsOpen(false); }}>
        <Info size={18} aria-hidden="true" />
      </Button>
      {!onInfo && headerVisible && metadataSlot && <div className="absolute right-24 top-20 z-30 max-w-[min(85vw,360px)]">{metadataSlot}</div>}
      <div className={`hud-top gtd-auto-header ${headerVisible ? "is-visible" : "is-hidden"}`}>

        {showObjective ? <div className="objective"><span className="system-label text-primary">OBJECTIVE</span><p>{snapshot.objective}</p></div> : <div />}

        <div className="hud-top-right">
          {onInfo ? <div className="system-label rounded border border-white/20 bg-black/45 px-2 py-1 text-white/80">
            MERIDIAN // {snapshot.meridianTime}
          </div> : <div className="relative">
            <button
              type="button"
              className="rounded border border-white/20 bg-black/55 px-3 py-2 text-left backdrop-blur-sm"
              aria-expanded={timeControlsOpen}
              aria-label="Meridian time development controls"
              onClick={() => setTimeControlsOpen((value) => !value)}
            >
              <span className="system-label text-white block font-semibold tracking-wide"
                aria-label="Current Meridian location">
                {snapshot.location}
              </span>
              <span className="system-label text-primary block mt-1">
                MERIDIAN // {snapshot.meridianTime}
              </span>
              <span className="system-label block opacity-70">
                {snapshot.interiorState.toUpperCase()} · {snapshot.meridianTimeScale}×
              </span>
            </button>

            {timeControlsOpen && (
              <div className="aob-game-glass-panel absolute right-0 top-full z-50 mt-2 w-64 p-3">
                <div className="system-label text-primary mb-2">
                  DEV TIME CONTROL
                </div>
                <input
                  type="time"
                  value={snapshot.meridianTime}
                  aria-label="Set Meridian time"
                  onChange={(event) => {
                    const minutes = parseTime(event.target.value);
                    if (minutes !== null) setMeridianTime(minutes);
                  }}
                  className="w-full rounded border border-white/20 bg-black/60 px-2 py-1 text-sm text-white"
                />
                <div className="mt-2 grid grid-cols-4 gap-1">
                  {[
                    ["Dawn", 6 * 60],
                    ["Noon", 12 * 60],
                    ["Dusk", 18 * 60],
                    ["Night", 0],
                  ].map(([label, minutes]) => (
                    <button
                      key={String(label)}
                      type="button"
                      className="rounded border border-white/15 px-1 py-1 text-[10px] uppercase tracking-wide"
                      onClick={() => setMeridianTime(Number(minutes))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="system-label mt-3 mb-1 opacity-70">CYCLE SPEED</div>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    ["Pause", 0],
                    ["48m", 1],
                    ["24m", 2],
                    ["6m", 8],
                  ].map(([label, scale]) => (
                    <button
                      key={String(label)}
                      type="button"
                      className={`rounded border px-1 py-1 text-[10px] uppercase tracking-wide ${
                        snapshot.meridianTimeScale === Number(scale)
                          ? "border-primary text-primary"
                          : "border-white/15"
                      }`}
                      onClick={() => setMeridianTimeScale(Number(scale))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>}

          {snapshot.flying && (
            <span className="system-label self-center rounded border border-white/30 bg-black/60 px-2 py-1 text-white">
              THE MACHINE / SURVEILLANCE
            </span>
          )}
          {showHeat && (
            <div aria-label={`Heat ${snapshot.heat}`}>
              <span className="system-label">HEAT / {snapshot.heat}</span>
              <div className="heat-dots">
                {[1, 2, 3, 4, 5].map((level) => (
                  <span
                    key={level}
                    className={`heat-dot ${level <= snapshot.heat ? "active" : ""}`}
                  />
                ))}
              </div>
            </div>
          )}


        </div>
      </div>

      <Button variant="control" className="gtd-pause-always" title="Pause menu" aria-label="Pause menu" onClick={pause}><Pause size={18}/></Button>
      {showInteraction && (
        <div className="hud-prompt" aria-live="polite">
          {mode === "keyboard" && <span className="key">E</span>}
          {interaction}
        </div>
      )}

      {showHealth && (
        <div className="hud-health" aria-label={`Health ${snapshot.health}`}>
          <span className="system-label">HEALTH</span>
          <div className="health-track">
            <div
              style={{
                width: `${Math.max(0, Math.min(100, snapshot.health))}%`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
