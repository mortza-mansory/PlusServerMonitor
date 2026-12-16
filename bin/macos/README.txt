Plus Server Monitor - macOS build
==================================

The macOS binary is NOT in this zip. Wails cannot cross-compile to
macOS from Linux/Windows (verified: "Crosscompiling to Mac not
currently supported") - a Mac build needs macOS + AppKit.

Get the macOS app from GitHub Actions (already configured in
.github/workflows/build.yml, job "macos-universal"):

1. Push this project to GitHub (repo: mortza-mansory/PlusServerMonitor).
2. Open the repo -> Actions tab -> "Build" workflow.
3. Either push to main / push a v* tag, or click "Run workflow".
4. When the run finishes, download the artifact
   "PlusServerMonitor-macos-universal" - it contains
   PlusServerMonitor.app (universal: Intel + Apple Silicon).
5. First run: the app is unsigned, so right-click the .app ->
   Open -> Open (only needed once).

Build it yourself on a Mac instead:
  go install github.com/wailsapp/wails/v2/cmd/wails@v2.10.2
  wails build -platform darwin/universal -clean
  (output: build/bin/PlusServerMonitor.app)
