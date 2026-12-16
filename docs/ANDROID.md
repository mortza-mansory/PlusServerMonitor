# Android — design and exact steps

**Wails has no Android target**, so no APK comes from the desktop build, and
none is faked here. The good news: the hard part (SSH, host-key pinning,
metrics/service/log parsing) is Go, and Go compiles to an Android library
with **gomobile**. The UI is pure TypeScript and already talks to a bridge
interface, so the same frontend runs in a Capacitor WebView.

## Architecture

```
frontend/src/main.ts ── bridge.ts (MonitorBridge interface)
                          ├─ desktop: Wails  -> app.go -> internal/controller
                          └─ Android: Capacitor plugin "PlusMonitor" (Kotlin)
                                        -> gomobile AAR (mobile/monitor)
                                        -> internal/controller (same Go code)
```

- `frontend/src/bridge.ts` — `connect / checkNow / services / serviceLogs /
  disconnect / loadState / saveState / version / onTerminal`, detected at
  runtime: Wails first, then Capacitor, then a no-backend fallback.
- `mobile/monitor/monitor.go` — gomobile-bindable face of the controller.
  Only strings cross the boundary; results are JSON with the same shapes
  `app.go` returns (`{"Metrics":{...},"Error":""}`). `New(dataDir)` takes the
  Android app-private files dir; `known_hosts.json` is pinned there.
  Password is never stored, same rule as desktop.
- `android/plugin/PlusMonitorPlugin.kt` — Capacitor plugin scaffold wrapping
  the AAR, SSH on a background executor, state in app-private `state.json`
  (password stripped), terminal lines forwarded as `terminal` events.
- `android/capacitor.config.ts` — appId
  `io.github.mortzamansory.plusservermonitor`, webDir `../frontend/dist`.

## Exact steps to a real APK (not done yet)

Needs: Go 1.25+, Node 22+, JDK 17, Android Studio (SDK + NDK),
`ANDROID_HOME` and `ANDROID_NDK_HOME` set.

```sh
# 1. Frontend (same dist the desktop embeds)
cd frontend && npm install && npm run build && cd ..

# 2. Go logic -> Android library
sh android/build-gomobile.sh
#    = gomobile bind -target=android -androidapi 24 \
#        -o android/app/libs/monitor.aar ./mobile/monitor

# 3. Capacitor Android project
cd android && npm install && npx cap add android && npx cap sync android

# 4. Wire the AAR + plugin into the generated project
#    - copy app/libs/monitor.aar into android/app/libs/ (generated project)
#    - app/build.gradle: implementation files('libs/monitor.aar')
#    - copy plugin/PlusMonitorPlugin.kt to
#      app/src/main/java/io/github/mortzamansory/plusservermonitor/
#    - register the plugin in MainActivity:
#        registerPlugin(PlusMonitorPlugin::class.java)
#    - AndroidManifest.xml: <uses-permission android:name="android.permission.INTERNET"/>
#    - verify generated gomobile Java names in the AAR if the scaffold
#      constructor/listener names differ (unzip -l app/libs/monitor.aar)

# 5. Build / run
npx cap open android   # Android Studio: Run, or Build > Generate Signed APK
```

## Rejected paths

- **Tauri mobile** — Android support exists, but the backend becomes Rust. No.
- **Flutter rewrite** — works, but rebuilds the sketch-exact HTML/CSS UI in
  widgets and replaces the Go SSH core. Only if mobile becomes the product.
- **JS SSH in the WebView** — throws away the tested Go controller and its
  host-key pinning. gomobile keeps one codebase; that is the whole point.

## Status

Scaffold-ready: bridge interface in the frontend, gomobile package compiles
and vets with the rest of the Go code, Capacitor config + plugin scaffold in
`android/`. **No APK has been built or tested on a device yet** — that needs
the Android SDK/NDK steps above and a real phone run.
