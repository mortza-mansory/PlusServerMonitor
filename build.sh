#!/bin/sh
# Plus Server Monitor — build for the current OS (Linux or macOS).
# Needs: Go 1.25+, Node 22+, Wails CLI v2.10.2
#   go install github.com/wailsapp/wails/v2/cmd/wails@v2.10.2
# Linux also needs: libgtk-3-dev libwebkit2gtk-4.1-dev build-essential pkg-config
#   sudo apt-get install -y libgtk-3-dev libwebkit2gtk-4.1-dev build-essential pkg-config
set -e
cd "$(dirname "$0")"

case "$(uname -s)" in
  Linux)
    # Ubuntu 24.04+ ships WebKitGTK 4.1; older distros with 4.0: drop the tag.
    wails build -platform linux/amd64 -tags webkit2_41 -clean
    echo "Built: build/bin/PlusServerMonitor"
    ;;
  Darwin)
    wails build -platform darwin/universal -clean
    echo "Built: build/bin/PlusServerMonitor.app (unsigned — right-click > Open on first run)"
    ;;
  *)
    echo "Use build.bat on Windows." >&2
    exit 1
    ;;
esac
