package main

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"

	"guardian/internal/controller"
	"guardian/internal/model"
)

type App struct {
	ctx     context.Context
	ctl     *controller.Controller
	windows bool
}

func NewApp() *App {
	return &App{ctl: &controller.Controller{}}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	a.ctl.Log = func(line string) {
		runtime.EventsEmit(ctx, "terminal", line)
	}
}

func (a *App) Version() string { return controller.Version }

type ConnectResult struct {
	Metrics model.Metrics
	Error   string
}

func (a *App) Connect(host, port, user, password string) ConnectResult {
	server := model.Server{Host: host, Port: port, User: user}
	if msg := server.Valid(); msg != "" {
		return ConnectResult{Error: msg}
	}
	if err := a.ctl.Connect(server, password); err != nil {
		return ConnectResult{Error: err.Error()}
	}
	m, err := a.ctl.Metrics(false)
	if err != nil || m.OS == "" {
		m2, err2 := a.ctl.Metrics(true)
		if err2 == nil && m2.OS != "" {
			m = m2
		} else if err != nil {
			return ConnectResult{Error: err.Error()}
		}
	}
	a.windows = m.Windows
	return ConnectResult{Metrics: m}
}

func (a *App) CheckNow() ConnectResult {
	m, err := a.ctl.Metrics(a.windows)
	if err != nil {
		return ConnectResult{Error: err.Error()}
	}
	return ConnectResult{Metrics: m}
}

type ServicesResult struct {
	Services []model.Service
	Error    string
}

func (a *App) Services(runtimeName string) ServicesResult {
	services, err := a.ctl.Services(runtimeName)
	if err != nil {
		return ServicesResult{Error: err.Error()}
	}
	return ServicesResult{Services: services}
}

func (a *App) ServiceLogs(runtimeName, name string) string {
	out, err := a.ctl.ServiceLogs(runtimeName, name)
	if err != nil && out == "" {
		return "ERROR: " + err.Error()
	}
	return out
}

func (a *App) Disconnect() { a.ctl.Close() }

func dataDir() string {
	exe, err := os.Executable()
	if err != nil {
		return "PlusServerMonitor-data"
	}
	return filepath.Join(filepath.Dir(exe), "PlusServerMonitor-data")
}

func statePath() string {
	return filepath.Join(dataDir(), "state.json")
}

func (a *App) LoadState() string {
	data, err := os.ReadFile(statePath())
	if err != nil {
		return "{}"
	}
	return string(data)
}

func (a *App) SaveState(state string) {
	var probe map[string]interface{}
	if json.Unmarshal([]byte(state), &probe) != nil {
		return
	}
	delete(probe, "password")
	clean, _ := json.Marshal(probe)
	path := statePath()
	os.MkdirAll(filepath.Dir(path), 0755)
	os.WriteFile(path, clean, 0600)
}

func (a *App) shutdown(ctx context.Context) {
	done := make(chan struct{})
	go func() {
		a.ctl.Close()
		close(done)
	}()
	select {
	case <-done:
	case <-time.After(2 * time.Second):
	}
}

func (a *App) beforeClose(ctx context.Context) bool {
	a.shutdown(ctx)
	return false
}
