import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "io.github.mortzamansory.plusservermonitor",
  appName: "Plus Server Monitor",
  webDir: "www",
  server: {
    androidScheme: "https",
  },
};

export default config;
