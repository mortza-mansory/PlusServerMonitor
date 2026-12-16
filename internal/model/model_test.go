package model

import "testing"

func TestParseMetrics(t *testing.T) {
	m := ParseMetrics("CPU=42.5\nRAM=63\nDISK=48\nOS=Ubuntu 24.04\nLOAD=0.5 0.4 0.3\n")
	if m.CPUPercent != 42.5 || m.OS != "Ubuntu" || m.Windows {
		t.Fatalf("bad %+v", m)
	}
}

func TestDetectWindows(t *testing.T) {
	if DetectOS("Microsoft Windows Server 2022") != "Windows Server" {
		t.Fatal("windows server")
	}
}

func TestServersRoundTrip(t *testing.T) {
	in := []Server{{Host: "1.2.3.4", Port: "22", User: "root", OS: "Debian"}}
	out := DecodeServers(EncodeServers(in))
	if len(out) != 1 || out[0] != in[0] {
		t.Fatalf("bad %+v", out)
	}
}

func TestParseServices(t *testing.T) {
	s := ParseServices("website|Up 3 days|2.1%|180MiB\nbackend|Up|5%|90MiB\n")
	if len(s) != 2 || s[0].CPU != "2.1%" {
		t.Fatalf("bad %+v", s)
	}
}

func TestParseMemUsageMB(t *testing.T) {
	cases := map[string]float64{
		"32.4MiB / 15.5GiB":  32.4,
		"101MiB / 15.5GiB":   101,
		"1.234GiB / 15.5GiB": 1.234 * 1024,
		"512MiB / 15.5GiB":   512,
		"180MB":              180,
		"2Gi":                2048,
		"750Mi":              750,
		"1048576KiB":         1024,
		"1.5GB":              1536,
	}
	for in, want := range cases {
		got := ParseMemUsageMB(in)
		if got < want-0.01 || got > want+0.01 {
			t.Fatalf("%q got %v want %v", in, got, want)
		}
	}
}

func TestParseMetricsRAMLoad(t *testing.T) {
	m := ParseMetrics("RAM=63.2\nRAMUSED=9.8\nRAMTOTAL=15.5\nLOAD=0.52 0.40 0.35\n")
	if m.RAMUsedGB != 9.8 || m.RAMTotalGB != 15.5 || m.Load != "0.52 0.40 0.35" {
		t.Fatalf("bad %+v", m)
	}
}

func TestCPUPercentFromProcStat(t *testing.T) {
	cases := []struct {
		name string
		prev string
		cur  string
		want float64
	}{
		{"half busy", "cpu 100 0 100 800 0 0 0 0 0 0", "cpu 150 0 150 900 0 0 0 0 0 0", 50},
		{"idle only", "cpu 100 0 100 800 0 0 0 0", "cpu 100 0 100 1000 0 0 0 0", 0},
		{"iowait is idle", "cpu 100 0 100 700 100 0 0 0", "cpu 150 0 150 800 100 0 0 0", 50},
		{"fully busy", "cpu 100 0 100 800 0 0 0 0", "cpu 200 0 100 800 0 0 0 0", 100},
		{"guest not double counted", "cpu 100 0 100 800 0 0 0 0 50 0", "cpu 100 0 100 900 0 0 0 0 150 0", 0},
		{"parse failure", "garbage", "cpu 150 0 150 900 0 0 0 0", 0},
		{"empty", "", "", 0},
		{"per-core line rejected", "cpu0 100 0 100 800 0 0 0 0", "cpu0 200 0 100 800 0 0 0 0", 0},
		{"counters went backwards", "cpu 200 0 100 900 0 0 0 0", "cpu 100 0 100 800 0 0 0 0", 0},
		{"identical samples", "cpu 100 0 100 800 0 0 0 0", "cpu 100 0 100 800 0 0 0 0", 0},
	}
	for _, c := range cases {
		if got := CPUPercentFromProcStat(c.prev, c.cur); got != c.want {
			t.Fatalf("%s: got %v want %v", c.name, got, c.want)
		}
	}
}

func TestParseMetricsCPUDelta(t *testing.T) {
	m := ParseMetrics("CPU1=cpu 100 0 100 800 0 0 0 0\nCPU2=cpu 125 0 125 950 0 0 0 0\nRAM=63\n")
	if m.CPUPercent != 25 {
		t.Fatalf("delta cpu got %v want 25", m.CPUPercent)
	}
	bad := ParseMetrics("CPU1=\nCPU2=broken\n")
	if bad.CPUPercent != 0 {
		t.Fatalf("failed parse must be 0 not %v", bad.CPUPercent)
	}
	clamped := ParseMetrics("CPU=150\n")
	if clamped.CPUPercent != 100 {
		t.Fatalf("clamp got %v", clamped.CPUPercent)
	}
	garbage := ParseMetrics("CPU=not-a-number\n")
	if garbage.CPUPercent != 0 {
		t.Fatalf("garbage cpu got %v", garbage.CPUPercent)
	}
}

func TestParseTopProcesses(t *testing.T) {
	out := "CPU=88\nPROC=101|12.5|3.1|nginx: worker process\nPROC=202|97.0|1.2|ffmpeg -i in.mp4\nPROC=bad|x|y|nope\nPROC=303|-5|0.5|idle-thing\nPROC=404|40|2|postgres: checkpointer\n"
	m := ParseMetrics(out)
	if len(m.TopProcesses) != 4 {
		t.Fatalf("want 4 procs got %+v", m.TopProcesses)
	}
	if m.TopProcesses[0].PID != 202 || m.TopProcesses[0].CPU != 97 || m.TopProcesses[0].Name != "ffmpeg -i in.mp4" {
		t.Fatalf("top proc wrong %+v", m.TopProcesses[0])
	}
	if m.TopProcesses[1].PID != 404 || m.TopProcesses[3].CPU != 0 {
		t.Fatalf("sort/clamp wrong %+v", m.TopProcesses)
	}
}

func TestParseTopProcessesCap10(t *testing.T) {
	out := ""
	for i := 1; i <= 15; i++ {
		out += "PROC=" + itoa(i) + "|" + itoa(i) + "|1|p\n"
	}
	m := ParseMetrics(out)
	if len(m.TopProcesses) != 10 || m.TopProcesses[0].CPU != 15 {
		t.Fatalf("cap wrong %+v", m.TopProcesses)
	}
}

func itoa(i int) string {
	if i < 10 {
		return string(rune('0' + i))
	}
	return string(rune('0'+i/10)) + string(rune('0'+i%10))
}
