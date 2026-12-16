@echo off
rem Plus Server Monitor - Windows build.
rem Needs: Go 1.25+, Node 22+, Wails CLI v2.10.2
rem   go install github.com/wailsapp/wails/v2/cmd/wails@v2.10.2
setlocal
cd /d "%~dp0"
wails build -platform windows/amd64 -clean
if errorlevel 1 exit /b %errorlevel%
echo Built: build\bin\PlusServerMonitor.exe
endlocal
