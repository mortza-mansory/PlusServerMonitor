// Bridge to the native backend. On Android this is the Capacitor plugin
// "PlusMonitor" (Kotlin) wrapping the gomobile AAR built from the desktop
// repo's mobile/monitor package — same Go SSH/metrics logic, same JSON
// shapes as the desktop app. In a plain browser there is no backend and
// the UI shows its empty/connect state; nothing is faked.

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
  TopProcesses?: ProcessInfo[];
  [key: string]: unknown;
}

export interface ProcessInfo {
  PID?: number;
  Name?: string;
  CPU?: number;
  Mem?: number;
  [key: string]: unknown;
}

export interface ConnectResult {
  Metrics: Metrics;
  Error: string;
}

export interface Service {
  Name?: string;
  Status?: string;
  CPU?: string;
  RAM?: string;
  [key: string]: unknown;
}

export interface ServicesResult {
  Services: Service[];
  Error: string;
}

export interface MonitorBridge {
  readonly available: boolean;
  connect(host: string, port: string, user: string, password: string): Promise<ConnectResult>;
  checkNow(): Promise<ConnectResult>;
  services(runtime: string): Promise<ServicesResult>;
  serviceLogs(runtime: string, name: string): Promise<string>;
  disconnect(): Promise<void>;
  loadState(): Promise<string>;
  saveState(state: string): Promise<void>;
  version(): Promise<string>;
  onTerminal(cb: (line: string) => void): void;
}

type AnyWindow = Window & Record<string, any>;

function capacitorBridge(w: AnyWindow): MonitorBridge | null {
  const plugin = w.Capacitor?.Plugins?.PlusMonitor;
  if (!plugin) return null;
  return {
    available: true,
    connect: (host, port, user, password) => plugin.connect({ host, port, user, password }),
    checkNow: () => plugin.checkNow(),
    services: (runtime) => plugin.services({ runtime }),
    serviceLogs: async (runtime, name) => (await plugin.serviceLogs({ runtime, name })).logs ?? "",
    disconnect: async () => plugin.disconnect(),
    loadState: async () => (await plugin.loadState()).state ?? "{}",
    saveState: async (state) => plugin.saveState({ state }),
    version: async () => (await plugin.version()).version ?? "",
    onTerminal: (cb) => plugin.addListener?.("terminal", (e: any) => cb(String(e?.line ?? ""))),
  };
}

function noneBridge(): MonitorBridge {
  const err: ConnectResult = { Metrics: {}, Error: "no native backend" };
  return {
    available: false,
    connect: async () => err,
    checkNow: async () => err,
    services: async () => ({ Services: [], Error: "no native backend" }),
    serviceLogs: async () => "",
    disconnect: async () => {},
    loadState: async () => localStorage.getItem("plusServerMonitorState") ?? "{}",
    saveState: async (state) => localStorage.setItem("plusServerMonitorState", state),
    version: async () => "",
    onTerminal: () => {},
  };
}

export const bridge: MonitorBridge =
  capacitorBridge(window as AnyWindow) ?? noneBridge();
