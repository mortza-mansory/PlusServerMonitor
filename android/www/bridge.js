// Bridge to the native backend. On Android this is the Capacitor plugin
// "PlusMonitor" (Kotlin) wrapping the gomobile AAR built from the desktop
// repo's mobile/monitor package — same Go SSH/metrics logic, same JSON
// shapes as the desktop app. In a plain browser there is no backend and
// the UI shows its empty/connect state; nothing is faked.
function capacitorBridge(w) {
    const plugin = w.Capacitor?.Plugins?.PlusMonitor;
    if (!plugin)
        return null;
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
        onTerminal: (cb) => plugin.addListener?.("terminal", (e) => cb(String(e?.line ?? ""))),
    };
}
function noneBridge() {
    const err = { Metrics: {}, Error: "no native backend" };
    return {
        available: false,
        connect: async () => err,
        checkNow: async () => err,
        services: async () => ({ Services: [], Error: "no native backend" }),
        serviceLogs: async () => "",
        disconnect: async () => { },
        loadState: async () => localStorage.getItem("plusServerMonitorState") ?? "{}",
        saveState: async (state) => localStorage.setItem("plusServerMonitorState", state),
        version: async () => "",
        onTerminal: () => { },
    };
}
export const bridge = capacitorBridge(window) ?? noneBridge();
