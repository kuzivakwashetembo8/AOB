// Update evidence alongside each implementation. Keep the last measured Android
// build here until its replacement is tested. Never substitute a packing estimate.
export type AndroidReport = {
  revision: string;
  bytes: number;
  minutes: number | null;
  smooth: boolean;
  crashed: boolean;
  qualityVerified: boolean;
  comparison?: string;
  offlineRevision?: string;
  offlineTest?: string;
  offlineVerified: boolean;
};
export const report: AndroidReport = {
  revision: "b735da2",
  bytes: 156538331,
  minutes: 30,
  smooth: true,
  crashed: false,
  qualityVerified: true,
  comparison: `Checked all six BMW finishes in close-up browser renders. The paints share the original reflection texture. Approved the shared horizon on 35962a9, identical in source to 662b341. Matched three North Heights views on 6ea55ee against e3bc024 at 1024 × 576 in Chromium. All 60 individual pedestrian renders were pixel-identical. Traffic models and road assets retained their original bytes.`,
  offlineVerified: true,
  offlineRevision: "662b341",
  offlineTest:
    "The tester closed the game, enabled airplane mode with Wi-Fi off and reopened it on a phone. North Heights loaded and was playable.",
};

export type Check = {
  title: string;
  summary: string;
  criteria: string;
  evidence?: string | undefined;
};
export const tasks: Check[] = [
  {
    title: "Track resource lifetimes",
    evidence:
      "In a packaged North Heights walk, six samples survived the return to the launcher. Tests cover interrupted sessions, pauses, bounded storage and cleanup.",
    summary: "Find what builds up as you move between blocks.",
    criteria:
      "Record frame times, memory, live textures and released meshes on repeated trips through the same intersection. Save the last samples before a crash.",
  },
  {
    title: "Share GPU textures",
    evidence:
      "Across 60 pedestrians tested six at a time in WebGL, peak live textures fell from 96 to 58. Every surviving texture stayed valid and each batch returned to one texture after disposal.",
    summary: "Let characters reuse compatible textures in graphics memory.",
    criteria:
      "Measure actual GPU allocations before and after sharing. Check that leaving a block releases unused textures without breaking characters still in view.",
  },
  {
    title: "Store identical textures once",
    evidence:
      "The signed APK maps 731 pedestrian images to 130 shared files. All matched their source bytes. All 60 models loaded locally. The eight traffic models already had distinct images.",
    summary: "Remove repeated images from character and vehicle files.",
    criteria:
      "Ship a shared image library in the APK. Verify every original image by hash and load all affected models offline. The packing experiment alone does not qualify.",
  },
  {
    title: "Separate production assets",
    evidence:
      "On 662b341 the signed APK measured 156,536,527 bytes. All 1,009 offline resources and eight vehicle pairs passed integrity checks. The export excludes development references and redundant root textures. The offline bundle passed integrity checks and loaded North Heights, distant traffic and all eight gallery vehicles locally.",
    summary: "Keep development models and unused artwork out of the export.",
    criteria:
      "Trace asset dependencies, package only required files and verify every playable route offline, including the vehicle gallery and distant traffic.",
  },
];
export const shipped: Check[] = [
  {
    title: "Share one visibility distance across the city",
    summary:
      "Keep nearby detail as streets, buildings, greenery and traffic fade into the sky together.",
    criteria:
      "Follow the player and match the current sky at all three distances. Keep the map and collisions intact.",
    evidence:
      "Web preview · Changing World visibility while stationary moved the horizon across the intersection at Near (60 m), Extended (124 m) and Far (188 m).",
  },
  {
    title: "Simplify distant traffic",
    summary: "Use lightweight vehicles at distance and detailed models up close.",
    criteria: "Load both representations for all eight models in North Heights.",
    evidence: "Build e3bc024 loaded all eight model pairs in the packaged game.",
  },
  {
    title: "Reuse traffic models",
    summary: "Reuse matching vehicles as traffic moves between blocks.",
    criteria: "Keep model and paint consistent across handoffs and release retired vehicles.",
    evidence:
      "A 36,000-step simulation kept vehicle views within the live fleet plus one spare per model. Disposal released all test meshes. This checks model reuse with proxy geometry. Phone frame times are measured separately.",
  },
  {
    title: "Restore resolution controls",
    summary: "Keep render resolution under player control.",
    criteria:
      "Changing the resolution must resize the render buffer while preserving the interface.",
    evidence:
      "In a packaged browser test of e3bc024, 50% changed the buffer from 854 × 480 to 427 × 240.",
  },
];
export const limit = 200_000_000;
export const duration = 30;
export function acceptance(r: AndroidReport): Check[] {
  const passed = (r.minutes ?? 0) >= duration && r.smooth && !r.crashed;
  const offlineBuild = r.offlineRevision ?? r.revision;
  return [
    {
      title: "Sustain smooth Android gameplay",
      summary: passed
        ? `The tester confirmed ${r.minutes} minutes of sustained play on ${r.revision}.`
        : "Play for 30 minutes with traffic and pedestrians enabled.",
      criteria:
        "Repeat a route on a physical phone. Compare frame times at the start and finish. Require no crashes, visible stalls or progressive slowdown.",
      evidence: passed
        ? `The tester reported a successful ${r.minutes}-minute Android session on ${r.revision}. No frame-time log was submitted.`
        : undefined,
    },
    {
      title: "Preserve visual quality",
      summary: "BMW bonnet, front bumper and door panels restored across paint variants.",
      criteria:
        "Check matched views of vehicles, faces, road markings and distant buildings against the approved baseline. Keep traffic density, detail and resolution intact.",
      evidence: r.qualityVerified
        ? (r.comparison ?? `Matched the approved baseline on ${r.revision}.`)
        : undefined,
    },
    {
      title: "Export below 200 MB",
      summary:
        r.bytes > 0 && r.bytes < limit && !r.offlineVerified
          ? "Size passed. A phone launch in airplane mode is pending."
          : r.bytes > 0 && r.bytes < limit && r.offlineVerified
            ? `APK size verified on ${r.revision}. Offline launch verified on ${offlineBuild}.`
            : "Measure the complete installable Android APK.",
      criteria:
        "Verify the signed APK is smaller than 200,000,000 bytes and launches offline. Exclude ZIP estimates and partial packages.",
      evidence:
        Number.isSafeInteger(r.bytes) && r.bytes > 0 && r.bytes < limit && r.offlineVerified
          ? `Verified ${r.bytes.toLocaleString("en-US")} bytes on ${r.revision}. Offline test on ${offlineBuild}. ${r.offlineTest ?? ""}`.trim()
          : undefined,
    },
  ];
}
export function progress(items: Check[]) {
  const done = items.filter((item) => item.evidence?.trim()).length;
  return {
    done,
    total: items.length,
    percent: items.length ? Math.floor((done * 100) / items.length) : 0,
  };
}
