// Package monitor is the gomobile-bindable Android face of Plus Server
// Monitor. It reuses the exact desktop SSH controller and model parsers;
// only basic types (string) cross the gomobile boundary, results are JSON
// with the same shapes app.go returns to the Wails frontend.
//
// Build the Android library (needs Android SDK + NDK, see docs/ANDROID.md):
//
//	gomobile bind -target=android -androidapi 24 -o android/app/libs/monitor.aar ./mobile/monitor
package monitor

import (
	"encoding/json"

	"guardian/internal/controller"
	"guardian/internal/model"
)

// LogListener receives terminal lines. Implemented in Kotlin by the
// Capacitor plugin and forwarded to the frontend as "terminal" events.
type LogListener interface {
	OnLog(line string)
}

// Monitor holds one SSH session, same as the desktop app.
type Monitor struct {
	ctl     *controller.Controller
	windows bool
}

// New creates a Monitor storing known_hosts.json in dataDir, which on
// Android must be the app-private files directory (context.filesDir).
func New(dataDir string) *Monitor {
	return &Monitor{ctl: &controller.Controller{DataDir: dataDir}}
}

func (m *Monitor) SetLogListener(listener LogListener) {
	if listener == nil {
		m.ctl.Log = nil
		return
	}
	m.ctl.Log = listener.OnLog
}

func (m *Monitor) Version() string { return controller.Version }

type connectResult struct {
	Metrics model.Metrics
	Error   string
}

func encode(v interface{}) string {
	data, err := json.Marshal(v)
	if err != nil {
		return `{"Error":"encode failed"}`
	}
	return string(data)
}

// Connect dials SSH (host-key pinned, password never stored) and returns
// the first metrics sample as JSON: {"Metrics":{...},"Error":""}.
func (m *Monitor) Connect(host, port, user, password string) string {
	server := model.Server{Host: host, Port: port, User: user}
	if msg := server.Valid(); msg != "" {
		return encode(connectResult{Error: msg})
	}
	if err := m.ctl.Connect(server, password); err != nil {
		return encode(connectResult{Error: err.Error()})
	}
	metrics, err := m.ctl.Metrics(false)
	if err != nil || metrics.OS == "" {
		winMetrics, winErr := m.ctl.Metrics(true)
		if winErr == nil && winMetrics.OS != "" {
			metrics = winMetrics
		} else if err != nil {
			return encode(connectResult{Error: err.Error()})
		}
	}
	m.windows = metrics.Windows
	return encode(connectResult{Metrics: metrics})
}

// CheckNow returns a fresh metrics sample as JSON, same shape as Connect.
func (m *Monitor) CheckNow() string {
	metrics, err := m.ctl.Metrics(m.windows)
	if err != nil {
		return encode(connectResult{Error: err.Error()})
	}
	return encode(connectResult{Metrics: metrics})
}

type servicesResult struct {
	Services []model.Service
	Error    string
}

// Services returns Docker/Podman/Kubernetes services as JSON:
// {"Services":[...],"Error":""}.
func (m *Monitor) Services(runtime string) string {
	services, err := m.ctl.Services(runtime)
	if err != nil {
		return encode(servicesResult{Error: err.Error()})
	}
	return encode(servicesResult{Services: services})
}

// ServiceLogs returns raw log text, or "ERROR: ..." like the desktop app.
func (m *Monitor) ServiceLogs(runtime, name string) string {
	out, err := m.ctl.ServiceLogs(runtime, name)
	if err != nil && out == "" {
		return "ERROR: " + err.Error()
	}
	return out
}

func (m *Monitor) Disconnect() { m.ctl.Close() }
