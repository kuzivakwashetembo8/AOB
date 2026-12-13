import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { pageHead } from "../lib/page-head";

const read = (path: string) => readFileSync(path, "utf8");

describe("A.O.B branding", () => {
  it("uses Age of Abundance in the launcher, loading screen and page metadata", () => {
    expect(read("src/routes/index.tsx")).toContain("AGE OF ABUNDANCE");
    expect(read("src/ui/menus/bootstrap.tsx")).toContain("AGE OF ABUNDANCE");
    expect(read("src/ui/menus/shell.tsx")).toContain("ABUNDANCE");
    expect(pageHead("Settings", "Game settings").meta).toContainEqual({
      title: "Settings — A.O.B | Age of Abundance",
    });
  });

  it("uses the new web-app and Android branding while retaining the PWA identity", () => {
    const manifest = JSON.parse(read("public/manifest.webmanifest"));
    expect(manifest.id).toBe("/");
    expect(manifest.name).toBe("A.O.B — Age of Abundance");
    expect(manifest.short_name).toBe("A.O.B");
    for (const icon of manifest.icons) {
      expect(icon.src).toMatch(/^\/icons\/aob-/);
      expect(existsSync("public" + icon.src)).toBe(true);
    }
    expect(read("capacitor.config.ts")).toContain('appId: "com.interlinkglobal.aob"');
    expect(read("capacitor.config.ts")).toContain('appName: "A.O.B"');
  });
});
