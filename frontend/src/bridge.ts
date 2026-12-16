// Bridge between the pure-TS frontend and the native backend.
// Desktop: Wails binds app.go as window.go.main.App.
// Android: Capacitor plugin "PlusMonitor" (Kotlin) wraps the gomobile AAR
// built from mobile/monitor, exposing the exact same method names/shapes.
// The UI only ever talks to this interface, never to Wails directly.

export interface Metrics {
  OS?: string;
  Windows?: boolean;
  CPUPercent?: number;
  RAMPercent?: number;
  RAMUsedGB?: number;
  RAMTotalGB?: number;
  DiskPercent?: number;
  Load?: string;
  TrafficIn?: string;
  TrafficOut?: string;
  Swap?: string;
  Processes?: string;
  Uptime?: string;
  TopProcesses?: unknown[];
  [key: string]: unknown;
}

export interface ConnectResult {
  Metrics: Metrics;
  Error: string;
}

export interface Service {
  Name?: string;
  name?: string;
  [key: string]: unknown;
}

export interface ServicesResult {
  Services: Service[];
  Error: string;
}

export interface MonitorBridge {
  readonly platform: "wails" | "capacitor" | "none";
  connect(host: string, port: string, user: string, password: string): Promise<ConnectResult>;
  checkNow(): Promise<ConnectResult>;
  services(runtime: string): Promise<ServicesResult>;
  serviceLogs(runtime: string, name: string): Promise<string>;
  disconnect(): Promise<void>;
  loadState(): Promise<string>;
  saveState(state: string): Promise<void>;
  version(): Promise<string>;
  onTerminal(line: (line: string) => void): void;
  openExternal(url: string): void;
  minimise(): void;
  toggleMaximise(): void;
  quit(): void;
}

type AnyWindow = Window & Record<string, any>;

function wailsBridge(w: AnyWindow): MonitorBridge | null {
  const app = w.go?.main?.App;
  if (!app) return null;
  const rt = () => w.runtime;
  return {
    platform: "wails",
    connect: (host, port, user, password) => app.Connect(host, port, user, password),
    checkNow: () => app.CheckNow(),
    services: (runtime) => app.Services(runtime),
    serviceLogs: (runtime, name) => app.ServiceLogs(runtime, name),
    disconnect: async () => app.Disconnect(),
    loadState: () => app.LoadState(),
    saveState: async (state) => app.SaveState(state),
    version: () => app.Version(),
    onTerminal: (cb) => rt()?.EventsOn("terminal", cb),
    openExternal: (url) => {
      try {
        rt().BrowserOpenURL(url);
      } catch {
        window.open(url, "_blank");
      }
    },
    minimise: () => rt()?.WindowMinimise(),
    toggleMaximise: () => rt()?.WindowToggleMaximise(),
    quit: () => rt()?.Quit(),
  };
}

function capacitorBridge(w: AnyWindow): MonitorBridge | null {
  const plugin = w.Capacitor?.Plugins?.PlusMonitor;
  if (!plugin) return null;
  return {
    platform: "capacitor",
    connect: (host, port, user, password) => plugin.connect({ host, port, user, password }),
    checkNow: () => plugin.checkNow(),
    services: (runtime) => plugin.services({ runtime }),
    serviceLogs: async (runtime, name) => (await plugin.serviceLogs({ runtime, name })).logs ?? "",
    disconnect: async () => plugin.disconnect(),
    loadState: async () => (await plugin.loadState()).state ?? "{}",
    saveState: async (state) => plugin.saveState({ state }),
    version: async () => (await plugin.version()).version ?? "",
    onTerminal: (cb) => plugin.addListener?.("terminal", (e: any) => cb(String(e?.line ?? ""))),
    openExternal: (url) => window.open(url, "_blank"),
    minimise: () => {},
    toggleMaximise: () => {},
    quit: () => {},
  };
}

function noneBridge(): MonitorBridge {
  const err = { Metrics: {}, Error: "no native backend" } as ConnectResult;
  return {
    platform: "none",
    connect: async () => err,
    checkNow: async () => err,
    services: async () => ({ Services: [], Error: "no native backend" }),
    serviceLogs: async () => "",
    disconnect: async () => {},
    loadState: async () => localStorage.getItem("plusServerMonitorState") ?? "{}",
    saveState: async (state) => localStorage.setItem("plusServerMonitorState", state),
    version: async () => "",
    onTerminal: () => {},
    openExternal: (url) => window.open(url, "_blank"),
    minimise: () => {},
    toggleMaximise: () => {},
    quit: () => {},
  };
}

export function detectBridge(): MonitorBridge {
  const w = window as AnyWindow;
  return wailsBridge(w) ?? capacitorBridge(w) ?? noneBridge();
}

export const bridge: MonitorBridge = detectBridge();
