// Bridge between the pure-TS frontend and the native backend.
// Desktop: Wails binds app.go as window.go.main.App.
// Android: Capacitor plugin "PlusMonitor" (Kotlin) wraps the gomobile AAR
// built from mobile/monitor, exposing the exact same method names/shapes.
// The UI only ever talks to this interface, never to Wails directly.
function wailsBridge(w) {
    const app = w.go?.main?.App;
    if (!app)
        return null;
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
            }
            catch {
                window.open(url, "_blank");
            }
        },
        minimise: () => rt()?.WindowMinimise(),
        toggleMaximise: () => rt()?.WindowToggleMaximise(),
        quit: () => rt()?.Quit(),
    };
}
function capacitorBridge(w) {
    const plugin = w.Capacitor?.Plugins?.PlusMonitor;
    if (!plugin)
        return null;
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
        onTerminal: (cb) => plugin.addListener?.("terminal", (e) => cb(String(e?.line ?? ""))),
        openExternal: (url) => window.open(url, "_blank"),
        minimise: () => { },
        toggleMaximise: () => { },
        quit: () => { },
    };
}
function noneBridge() {
    const err = { Metrics: {}, Error: "no native backend" };
    return {
        platform: "none",
        connect: async () => err,
        checkNow: async () => err,
        services: async () => ({ Services: [], Error: "no native backend" }),
        serviceLogs: async () => "",
        disconnect: async () => { },
        loadState: async () => localStorage.getItem("plusServerMonitorState") ?? "{}",
        saveState: async (state) => localStorage.setItem("plusServerMonitorState", state),
        version: async () => "",
        onTerminal: () => { },
        openExternal: (url) => window.open(url, "_blank"),
        minimise: () => { },
        toggleMaximise: () => { },
        quit: () => { },
    };
}
export function detectBridge() {
    const w = window;
    return wailsBridge(w) ?? capacitorBridge(w) ?? noneBridge();
}
export const bridge = detectBridge();
