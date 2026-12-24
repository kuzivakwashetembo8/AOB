import { it, expect, describe } from "vitest";
import { defaults } from "../ui/menus/settings-state";
import { mobileFleetScale } from "../game/experiments/north-heights-presentation-006";
describe("North Heights vehicle preview resolution", () => {
  const display = { width: 1366, height: 768, dpr: 1 };
  it("keeps the default at full viewport dimensions and limits opt-in adaptation", () => {
    expect(mobileFleetScale(defaults, display)).toBe(1);
    expect(mobileFleetScale(defaults, display, 2.25)).toBe(1.15);
  });
  it("keeps explicit physical resolution independent of previous slow frames or quality", () => {
    for (const quality of ["Low", "Medium", "High", "Ultra"]) {
      for (const renderScalePercent of [50, 75, 100, 125]) {
        const scale = mobileFleetScale(
          { ...defaults, quality, renderClarity: "Custom", renderScalePercent },
          display,
          2.25,
        );
        expect(1 / scale).toBeCloseTo(renderScalePercent / 100);
      }
      expect(
        mobileFleetScale(
          { ...defaults, quality, renderClarity: "Native" },
          { width: 800, height: 360, dpr: 3 },
          2.25,
        ),
      ).toBeCloseTo(1 / 3);
    }
  });
  it("separates each clarity preset and respects the maximum buffer size", () => {
    for (const d of [display, { width: 850, height: 390, dpr: 3 }]) {
      const balanced = mobileFleetScale({ ...defaults, renderClarity: "Balanced" }, d);
      const sharp = mobileFleetScale({ ...defaults, renderClarity: "Sharper" }, d);
      expect(balanced).toBeGreaterThan(mobileFleetScale(defaults, d));
      expect(sharp).toBeLessThan(mobileFleetScale(defaults, d));
    }
    const scale = mobileFleetScale(
      { ...defaults, renderClarity: "Custom", renderScalePercent: 125 },
      { width: 3840, height: 2160, dpr: 3 },
    );
    expect((3840 * 2160) / scale ** 2).toBeLessThanOrEqual(6000000.01);
  });
});
