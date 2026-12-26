import { describe, expect, it, vi } from "vitest";
import { brakeSpeed, manualLimit, dashboardSpeed } from "@/game/traffic/driving-profile";
import { FLEET_VEHICLES } from "@/game/vehicles/nh-fleet-vehicles";
import { interactionTake } from "@/game/audio/interaction-voice";
import { waveInMotion } from "@/game/experiments/pedestrian-reactions";
import type { PedAgent001 } from "@/game/experiments/north-heights-pedestrian-simulator-001";
import { trackMetadata, RadioController } from "@/game/audio/radio/radio-controller";
import { resolveNorthHeightsThirdPersonCamera } from "@/game/camera/third-person-camera-constraints";

describe("TII-001", () => {
  it("routes every spoken player line to the speaker's bank", () => {
    for (const cue of [
      "greet",
      "hello",
      "blocked",
      "insult",
      "ask",
      "question",
      "reply",
      "alarm",
      "pain",
    ] as const) {
      for (let i = 0; i < 6; i++) {
        expect(interactionTake({ gender: "male" }, cue, i)).toBeLessThan(16);
        expect(interactionTake({ gender: "female" }, cue, i)).toBeGreaterThanOrEqual(16);
      }
    }
  });
  it("brakes immediately at three speeds, progressively at speed and stops from 20 within .4 s", () => {
    const times = [20, 55, 90].map((kmh) => {
      let v = kmh / 3.6,
        elapsed = 0;
      const steps = [];
      while (v > 0 && elapsed < 5) {
        const before = v;
        v = brakeSpeed(v, 0.05, elapsed);
        expect(v).toBeLessThan(before);
        steps.push(before - v);
        elapsed += 0.05;
      }
      if (kmh === 90) {
        expect(steps.length).toBeGreaterThan(16);
        for (let i = 1; i <= 16; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]!);
      }
      return elapsed;
    });
    expect(times[0]).toBeLessThanOrEqual(0.4);
    expect(times[1]).toBeGreaterThan(times[0]!);
    expect(times[2]).toBeGreaterThan(times[1]!);
  });
  it("gives every production car its own cap, with clear performance tiers", () => {
    const caps = FLEET_VEHICLES.map((m) => manualLimit(m.id));
    expect(new Set(caps).size).toBe(FLEET_VEHICLES.length);
    expect(Math.min(...caps)).toBeGreaterThan(90 / 3.6);
    expect(Math.max(...caps) / Math.min(...caps)).toBeGreaterThan(1.8);
    expect(dashboardSpeed(25, "KMH")).toBe(90);
    expect(dashboardSpeed(25, "MPH")).toBe(56);
  });
  it("only interrupts a walking wave inside the personal radius or path", () => {
    const npc = { x: 0, z: 0, state: "walk", heading: 0 } as PedAgent001;
    expect(waveInMotion(npc, { x: 1.5, z: 0 })).toBe(false);
    expect(waveInMotion(npc, { x: 1.6, z: 0 })).toBe(true);
    expect(waveInMotion(npc, { x: 0.2, z: 2 })).toBe(false);
    expect(waveInMotion(npc, { x: 0.2, z: -2 })).toBe(true);
  });
  it("keeps the shoulder offset proportional to the view", () => {
    const ratio = (0.3 * Math.tan(1.05 / 2) * 16) / 9;
    const view = resolveNorthHeightsThirdPersonCamera(
      { x: 0, y: 1, z: 0 },
      0,
      0,
      5,
      () => 0,
      [],
      false,
      ratio,
    );
    expect(view.position.x).toBeCloseTo(-ratio * view.radius);
    expect(view.position.y).toBeCloseTo(1.55);
  });
  it("resolves metadata, pauses, resumes, wraps local tracks and exits", async () => {
    expect(trackMetadata({ title: "Test", url: "" }).artist).toBeTruthy();
    class Player extends EventTarget {
      pause = vi.fn();
      play = vi.fn(async () => {});
      load = vi.fn();
      removeAttribute = vi.fn();
    }
    vi.stubGlobal("Audio", Player);
    try {
      const radio = new RadioController();
      radio.enterVehicle();
      await Promise.resolve();
      expect(radio.getSnapshot().track.artist).toBe("kuzivakwashetembo8");
      radio.togglePlayback();
      expect(radio.getSnapshot().musicPaused).toBe(true);
      radio.togglePlayback();
      expect(radio.getSnapshot().musicPaused).toBe(false);
      for (const d of [-1, 1] as const) {
        radio.skip(d);
        await Promise.resolve();
        expect(radio.getSnapshot().status).toBe("playing");
      }
      radio.exitVehicle();
      expect(radio.getSnapshot().status).toBe("off");
      radio.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
