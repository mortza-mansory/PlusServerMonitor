package model

import (
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
)

type Server struct {
	Host string
	Port string
	User string
	OS   string
}

func (s Server) Label() string {
	if s.OS != "" {
		return fmt.Sprintf("[%s] %s@%s", s.OS, s.User, s.Host)
	}
	return fmt.Sprintf("%s@%s", s.User, s.Host)
}

func (s Server) Valid() string {
	if strings.TrimSpace(s.Host) == "" {
		return "host is empty"
	}
	if strings.TrimSpace(s.User) == "" {
		return "username is empty"
	}
	if s.Port != "" {
		if _, err := strconv.Atoi(s.Port); err != nil {
			return "port is not a number"
		}
	}
	return ""
}

func EncodeServers(servers []Server) []string {
	out := make([]string, 0, len(servers))
	for _, s := range servers {
		out = append(out, strings.Join([]string{s.Host, s.Port, s.User, s.OS}, "|"))
	}
	return out
}

func DecodeServers(lines []string) []Server {
	var out []Server
	for _, line := range lines {
		p := strings.Split(line, "|")
		if len(p) < 3 {
			continue
		}
		s := Server{Host: p[0], Port: p[1], User: p[2]}
		if len(p) > 3 {
			s.OS = p[3]
		}
		out = append(out, s)
	}
	return out
}

type Metrics struct {
	CPUPercent   float64
	RAMPercent   float64
	RAMUsedGB    float64
	RAMTotalGB   float64
	DiskPercent  float64
	Uptime       string
	Load         string
	TrafficIn    string
	TrafficOut   string
	Swap         string
	Processes    string
	OS           string
	Windows      bool
	TopProcesses []ProcessInfo
}

type ProcessInfo struct {
	PID  int
	Name string
	CPU  float64
	Mem  float64
}

type Service struct {
	Name   string
	Status string
	CPU    string
	RAM    string
	RAMMB  float64
}

func ParseMemUsageMB(s string) float64 {
	used := strings.TrimSpace(strings.Split(s, "/")[0])
	m := memRe.FindStringSubmatch(used)
	if m == nil {
		return 0
	}
	v, _ := strconv.ParseFloat(m[1], 64)
	switch strings.ToLower(m[2]) {
	case "tib", "tb":
		return v * 1024 * 1024
	case "gib", "gb", "g", "gi":
		return v * 1024
	case "mib", "mb", "m", "mi":
		return v
	case "kib", "kb", "k", "ki":
		return v / 1024
	case "b", "":
		return v / 1048576
	}
	return v
}

var KnownOS = []string{
	"Ubuntu", "Debian", "CentOS", "Rocky Linux", "AlmaLinux", "Fedora",
	"RHEL", "Arch Linux", "Alpine", "openSUSE", "SUSE", "Gentoo",
	"Slackware", "Manjaro", "Linux Mint", "Kali", "Oracle Linux",
	"FreeBSD", "Windows", "Windows Server",
}

func DetectOS(osRelease string) string {
	lower := strings.ToLower(osRelease)
	checks := []struct{ key, name string }{
		{"windows server", "Windows Server"},
		{"windows", "Windows"},
		{"ubuntu", "Ubuntu"},
		{"debian", "Debian"},
		{"rocky", "Rocky Linux"},
		{"almalinux", "AlmaLinux"},
		{"centos", "CentOS"},
		{"fedora", "Fedora"},
		{"red hat", "RHEL"},
		{"rhel", "RHEL"},
		{"arch", "Arch Linux"},
		{"alpine", "Alpine"},
		{"opensuse", "openSUSE"},
		{"suse", "SUSE"},
		{"gentoo", "Gentoo"},
		{"slackware", "Slackware"},
		{"manjaro", "Manjaro"},
		{"mint", "Linux Mint"},
		{"kali", "Kali"},
		{"oracle", "Oracle Linux"},
		{"freebsd", "FreeBSD"},
	}
	for _, c := range checks {
		if strings.Contains(lower, c.key) {
			return c.name
		}
	}
	if strings.TrimSpace(osRelease) != "" {
		return "Linux"
	}
	return ""
}

func parseProcStatCPU(line string) (total, idle float64, ok bool) {
	fields := strings.Fields(line)
	if len(fields) < 5 || fields[0] != "cpu" {
		return 0, 0, false
	}
	vals := make([]float64, 0, len(fields)-1)
	for _, f := range fields[1:] {
		v, err := strconv.ParseFloat(f, 64)
		if err != nil || v < 0 {
			return 0, 0, false
		}
		vals = append(vals, v)
	}
	n := len(vals)
	if n > 8 {
		n = 8
	}
	for _, v := range vals[:n] {
		total += v
	}
	idle = vals[3]
	if len(vals) > 4 {
		idle += vals[4]
	}
	return total, idle, total > 0
}

func CPUPercentFromProcStat(prevLine, curLine string) float64 {
	prevTotal, prevIdle, ok1 := parseProcStatCPU(prevLine)
	curTotal, curIdle, ok2 := parseProcStatCPU(curLine)
	if !ok1 || !ok2 {
		return 0
	}
	totalDelta := curTotal - prevTotal
	idleDelta := curIdle - prevIdle
	if totalDelta <= 0 || idleDelta < 0 {
		return 0
	}
	if idleDelta > totalDelta {
		idleDelta = totalDelta
	}
	pct := 100 * (1 - idleDelta/totalDelta)
	if pct < 0 {
		return 0
	}
	if pct > 100 {
		return 100
	}
	return pct
}

func ParseMetrics(out string) Metrics {
	m := Metrics{}
	var cpu1, cpu2 string
	hasCPU := false
	for _, line := range strings.Split(out, "\n") {
		k, v, ok := strings.Cut(strings.TrimSpace(line), "=")
		if !ok {
			continue
		}
		switch k {
		case "CPU1":
			cpu1 = v
		case "CPU2":
			cpu2 = v
		case "CPU":
			if parsed, err := strconv.ParseFloat(v, 64); err == nil {
				m.CPUPercent = parsed
				hasCPU = true
			}
		case "RAM":
			m.RAMPercent, _ = strconv.ParseFloat(v, 64)
		case "RAMUSED":
			m.RAMUsedGB, _ = strconv.ParseFloat(v, 64)
		case "RAMTOTAL":
			m.RAMTotalGB, _ = strconv.ParseFloat(v, 64)
		case "DISK":
			m.DiskPercent, _ = strconv.ParseFloat(v, 64)
		case "UPTIME":
			m.Uptime = v
		case "LOAD":
			m.Load = v
		case "RX":
			m.TrafficIn = v
		case "TX":
			m.TrafficOut = v
		case "SWAP":
			m.Swap = v
		case "PROCS":
			m.Processes = v
		case "PROC":
			parts := strings.SplitN(v, "|", 4)
			if len(parts) == 4 {
				pid, err := strconv.Atoi(strings.TrimSpace(parts[0]))
				name := strings.TrimSpace(parts[3])
				if err == nil && name != "" {
					if len(name) > 80 {
						name = name[:80]
					}
					cpu, _ := strconv.ParseFloat(strings.TrimSpace(parts[1]), 64)
					mem, _ := strconv.ParseFloat(strings.TrimSpace(parts[2]), 64)
					if cpu < 0 {
						cpu = 0
					}
					if mem < 0 {
						mem = 0
					}
					m.TopProcesses = append(m.TopProcesses, ProcessInfo{PID: pid, Name: name, CPU: cpu, Mem: mem})
				}
			}
		case "OS":
			m.OS = DetectOS(v)
			m.Windows = strings.HasPrefix(m.OS, "Windows")
		}
	}
	sort.SliceStable(m.TopProcesses, func(i, j int) bool {
		return m.TopProcesses[i].CPU > m.TopProcesses[j].CPU
	})
	if len(m.TopProcesses) > 10 {
		m.TopProcesses = m.TopProcesses[:10]
	}
	if cpu1 != "" || cpu2 != "" {
		m.CPUPercent = CPUPercentFromProcStat(cpu1, cpu2)
	} else if hasCPU {
		if m.CPUPercent < 0 {
			m.CPUPercent = 0
		}
		if m.CPUPercent > 100 {
			m.CPUPercent = 100
		}
	}
	return m
}

func ParseServices(out string) []Service {
	var services []Service
	for _, line := range strings.Split(out, "\n") {
		parts := strings.Split(strings.TrimSpace(line), "|")
		if len(parts) < 2 || parts[0] == "" {
			continue
		}
		s := Service{Name: parts[0], Status: parts[1]}
		if len(parts) > 2 {
			s.CPU = parts[2]
		}
		if len(parts) > 3 {
			s.RAM = parts[3]
		}
		services = append(services, s)
	}
	return services
}

var memRe = regexp.MustCompile(`(?i)^([0-9]+(?:\.[0-9]+)?)\s*([a-z]{0,3})$`)
