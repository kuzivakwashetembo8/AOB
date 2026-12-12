import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.interlinkglobal.aob",
  appName: "A.O.B",
  webDir: ".capacitor-web",
  server: {
    androidScheme: "https",
    cleartext: false,
  },
};

export default config;
