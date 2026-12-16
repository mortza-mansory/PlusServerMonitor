# Android — architecture and exact steps

This is a **separate project** from the desktop app, with its own adaptive
mobile UX (bottom nav, touch targets, bottom-sheet diagnosis). It shares the
desktop's design language — sharp edges, theme presets, fa/en — and, through
gomobile, the exact same Go SSH/metrics logic. No Rust, no JS SSH rewrite,
no fake APK: **no APK has been built or device-tested yet.**

## Architecture

```
src/main.ts ── src/bridge.ts (MonitorBridge)
                 └─ Capacitor plugin "PlusMonitor" (native/PlusMonitorPlugin.kt)
                      └─ gomobile AAR from desktop repo mobile/monitor
                           └─ internal/controller + internal/model (Go, shared)
```

- `src/bridge.ts` — connect / checkNow / services / serviceLogs / disconnect /
  loadState / saveState / version / onTerminal. Without the native plugin
  (plain browser) it reports no backend and the UI shows the connect state;
  no data is faked.
- Shared Go logic stays in the desktop repo (`mobile/monitor` package) so
  host-key pinning, parsers and commands exist exactly once. This project
  consumes it as an AAR; it does not copy the Go code.
- State (saved servers, language, theme) lives in app-private storage via
  the plugin; the password is never stored, same rule as desktop.
- `known_hosts.json` is pinned in the app-private files dir (`New(dataDir)`).

## Exact steps to a real APK

Needs: Go 1.25+, Node 22+, JDK 17, Android Studio (SDK + NDK),
`ANDROID_HOME` / `ANDROID_NDK_HOME` set, desktop repo checked out beside
this one (or set `PLUS_DESKTOP_DIR`).

```sh
# 1. Frontend -> www/
npm install && npm run build

# 2. Go logic -> Android library (from the desktop repo)
sh build-gomobile.sh
#    = gomobile bind -target=android -androidapi 24 \
#        -o android/app/libs/monitor.aar ./mobile/monitor   (in desktop repo)

# 3. Capacitor Android project
npx cap add android && npx cap sync android

# 4. Wire native pieces into the generated project
#    - monitor.aar -> android/app/libs/, app/build.gradle:
#        implementation files('libs/monitor.aar')
#    - native/PlusMonitorPlugin.kt ->
#        android/app/src/main/java/io/github/mortzamansory/plusservermonitor/
#    - MainActivity: registerPlugin(PlusMonitorPlugin::class.java)
#    - AndroidManifest.xml:
#        <uses-permission android:name="android.permission.INTERNET"/>
#    - verify generated gomobile Java names in the AAR if the scaffold
#      constructor/listener names differ (unzip -l android/app/libs/monitor.aar)

# 5. Run / sign
npx cap open android   # Android Studio: Run on device, or signed APK/AAB
```

## Adaptive UX notes

- Bottom navigation (Dashboard / Services / check / Charts / Logger),
  48px+ touch targets, safe-area insets, one-column cards that widen on
  tablets, bottom-sheet process diagnosis on chart tap.
- Choices are dropdowns (server, language, theme, runtime, log service),
  same UI language as desktop.
- fa = RTL + Shamsi conventions, en = LTR; language switch before login.
- Auto-check every 60s, paused while the app is hidden, stops after 3
  consecutive failures instead of hammering a dead session.
