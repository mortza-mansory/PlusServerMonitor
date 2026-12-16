#!/bin/sh
# Build the shared Go SSH/metrics logic (desktop repo, mobile/monitor)
# as an Android library for this project.
# Needs: Go 1.25+, Android SDK + NDK (ANDROID_HOME / ANDROID_NDK_HOME), JDK 17.
# Desktop repo location: $PLUS_DESKTOP_DIR or ../server-guardian-wails
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
DESKTOP="${PLUS_DESKTOP_DIR:-$HERE/../server-guardian-wails}"
if [ ! -d "$DESKTOP/mobile/monitor" ]; then
  echo "Desktop repo not found at $DESKTOP (set PLUS_DESKTOP_DIR)." >&2
  exit 1
fi
go install golang.org/x/mobile/cmd/gomobile@latest
export PATH="$PATH:$(go env GOPATH)/bin"
gomobile init
mkdir -p "$HERE/android/app/libs"
cd "$DESKTOP"
gomobile bind -target=android -androidapi 24 \
  -o "$HERE/android/app/libs/monitor.aar" ./mobile/monitor
echo "Built: android/app/libs/monitor.aar"
