package controller

import (
	"fmt"
	"net"
	"strings"
	"sync"
	"time"

	"golang.org/x/crypto/ssh"

	"guardian/internal/model"
)

const Version = "2.0.0"

type Controller struct {
	Log func(string)
	// DataDir overrides where known_hosts.json lives. Empty means the
	// PlusServerMonitor-data folder beside the executable (desktop).
	// Android (gomobile) passes the app-private files directory.
	DataDir string
	mu      sync.Mutex
	cli     *ssh.Client
}

func (c *Controller) log(line string) {
	if c.Log != nil {
		c.Log(line)
	}
}

func (c *Controller) Connect(server model.Server, password string) error {
	c.mu.Lock()
	defer c.mu.Unlock()
	port := server.Port
	if port == "" {
		port = "22"
	}
	addr := net.JoinHostPort(server.Host, port)
	path, err := c.knownHostsPath()
	if err != nil {
		return err
	}
	hosts, err := loadKnownHosts(path)
	if err != nil {
		return err
	}
	var pinErr error
	var firstSeen bool
	config := &ssh.ClientConfig{
		User: server.User,
		Auth: []ssh.AuthMethod{ssh.Password(password)},
		HostKeyCallback: func(hostname string, remote net.Addr, key ssh.PublicKey) error {
			fp := ssh.FingerprintSHA256(key)
			first, err := checkKnownHost(hosts, addr, fp)
			if err != nil {
				pinErr = err
				return err
			}
			firstSeen = first
			if first {
				c.log("server identity pinned: " + fp)
				return saveKnownHosts(path, hosts)
			}
			c.log("server identity verified: " + fp)
			return nil
		},
		Timeout: 15 * time.Second,
	}
	cli, err := ssh.Dial("tcp", addr, config)
	if err != nil {
		if pinErr != nil {
			return pinErr
		}
		return err
	}
	if c.cli != nil {
		c.cli.Close()
	}
	c.cli = cli
	_ = firstSeen
	c.log("connected to " + addr)
	return nil
}

func (c *Controller) Close() {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.cli != nil {
		c.cli.Close()
		c.cli = nil
	}
}

func (c *Controller) run(cmd string) (string, error) {
	c.mu.Lock()
	cli := c.cli
	c.mu.Unlock()
	if cli == nil {
		return "", fmt.Errorf("not connected")
	}
	session, err := cli.NewSession()
	if err != nil {
		return "", err
	}
	defer session.Close()
	out, err := session.CombinedOutput(cmd)
	return string(out), err
}

const linuxMetrics = `echo "CPU1=$(head -n 1 /proc/stat 2>/dev/null)"
sleep 1
echo "CPU2=$(head -n 1 /proc/stat 2>/dev/null)"
echo "OS=$(. /etc/os-release 2>/dev/null; echo $PRETTY_NAME)"
free -m | awk '/^Mem:/ {printf "RAM=%.1f\nRAMUSED=%.1f\nRAMTOTAL=%.1f\n", $3*100/$2, $3/1024, $2/1024} /^Swap:/ {printf "SWAP=%s/%s MB\n", $3, $2}'
echo "DISK=$(df -P / | awk 'NR==2 {gsub("%","",$5); print $5}')"
echo "UPTIME=$(uptime -p 2>/dev/null || uptime)"
echo "LOAD=$(cut -d' ' -f1-3 /proc/loadavg)"
awk 'NR>2 {rx+=$2; tx+=$10} END {printf "RX=%.1f GB\nTX=%.1f GB\n", rx/1073741824, tx/1073741824}' /proc/net/dev
echo "PROCS=$(ps aux | wc -l)"
procs=$(COLUMNS=200 top -b -n 2 -d 1 -o %CPU 2>/dev/null | awk '/^top -/{n++} n==2 && $1 ~ /^[0-9]+$/ && c<10 {cmd=$12; for(i=13;i<=NF;i++)cmd=cmd" "$i; gsub(/\|/," ",cmd); printf "PROC=%s|%s|%s|%s\n",$1,$9,$10,cmd; c++}')
if [ -z "$procs" ]; then procs=$(ps aux --sort=-%cpu 2>/dev/null | awk 'NR>1 && NR<=11 {cmd=$11; for(i=12;i<=NF;i++)cmd=cmd" "$i; gsub(/\|/," ",cmd); printf "PROC=%s|%s|%s|%s\n",$2,$3,$4,cmd}'); fi
printf "%s\n" "$procs"`

const windowsMetrics = `powershell -NoProfile -Command "$os=Get-CimInstance Win32_OperatingSystem; $cpu=(Get-Counter '\Processor(_Total)\% Processor Time').CounterSamples.CookedValue; $total=$os.TotalVisibleMemorySize/1MB; $free=$os.FreePhysicalMemory/1MB; $used=$total-$free; $disk=Get-CimInstance Win32_LogicalDisk -Filter \"DeviceID='C:'\"; $net=Get-NetAdapterStatistics | Measure-Object -Property ReceivedBytes,SentBytes -Sum; Write-Output ('OS='+$os.Caption); Write-Output ('CPU='+[math]::Round($cpu,1)); Write-Output ('RAM='+[math]::Round($used*100/$total,1)); Write-Output ('RAMUSED='+[math]::Round($used,1)); Write-Output ('RAMTOTAL='+[math]::Round($total,1)); Write-Output ('DISK='+[math]::Round(100-$disk.FreeSpace*100/$disk.Size,1)); Write-Output ('UPTIME='+$os.LastBootUpTime); Write-Output ('LOAD='+$cpu); Write-Output ('RX='+[math]::Round(($net|Where-Object Property -eq ReceivedBytes).Sum/1GB,1)+' GB'); Write-Output ('TX='+[math]::Round(($net|Where-Object Property -eq SentBytes).Sum/1GB,1)+' GB'); Write-Output ('PROCS='+(Get-Process).Count); $cores=(Get-CimInstance Win32_ComputerSystem).NumberOfLogicalProcessors; $totalBytes=$os.TotalVisibleMemorySize*1KB; Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object { $_.Name -ne '_Total' -and $_.Name -ne 'Idle' } | Sort-Object PercentProcessorTime -Descending | Select-Object -First 10 | ForEach-Object { Write-Output ('PROC='+$_.IDProcess+'|'+[math]::Round($_.PercentProcessorTime/$cores,1)+'|'+[math]::Round($_.WorkingSet*100/$totalBytes,1)+'|'+($_.Name -replace '\|',' ')) }"`

func (c *Controller) Metrics(windows bool) (model.Metrics, error) {
	cmd := linuxMetrics
	if windows {
		cmd = windowsMetrics
	}
	c.log("$ metrics check")
	out, err := c.run(cmd)
	if err != nil && out == "" {
		return model.Metrics{}, err
	}
	return model.ParseMetrics(out), nil
}

func (c *Controller) Services(runtime string) ([]model.Service, error) {
	var cmd string
	switch runtime {
	case "Podman":
		cmd = `podman ps --format "{{.Names}}|{{.Status}}" ; podman stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}"`
	case "Kubernetes":
		cmd = `kubectl get pods --all-namespaces --no-headers | awk '{print $2"|"$4}' ; kubectl top pods --all-namespaces --no-headers 2>/dev/null | awk '{print $2"|"$3"|"$4}'`
	default:
		runtime = "Docker"
		cmd = `docker ps --format "{{.Names}}|{{.Status}}" ; docker stats --no-stream --format "{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}"`
	}
	c.log("$ " + strings.ToLower(runtime) + " services check")
	out, err := c.run(cmd)
	if err != nil && out == "" {
		return nil, err
	}
	stats := map[string][2]string{}
	var services []model.Service
	for _, line := range strings.Split(out, "\n") {
		parts := strings.Split(strings.TrimSpace(line), "|")
		if len(parts) == 3 {
			stats[parts[0]] = [2]string{parts[1], parts[2]}
		}
	}
	for _, s := range model.ParseServices(out) {
		if strings.Contains(s.Status, "%") || strings.Contains(s.Status, "MiB") {
			continue
		}
		if st, ok := stats[s.Name]; ok {
			s.CPU, s.RAM = st[0], st[1]
			s.RAMMB = model.ParseMemUsageMB(st[1])
		}
		services = append(services, s)
	}
	return services, nil
}

func (c *Controller) ServiceLogs(runtime, name string) (string, error) {
	var cmd string
	switch runtime {
	case "Podman":
		cmd = "podman logs --tail 200 " + shellQuote(name) + " 2>&1"
	case "Kubernetes":
		cmd = "kubectl logs --tail=200 " + shellQuote(name) + " 2>&1"
	default:
		cmd = "docker logs --tail 200 " + shellQuote(name) + " 2>&1"
	}
	c.log("$ logs: " + name)
	return c.run(cmd)
}

func shellQuote(s string) string {
	return "'" + strings.ReplaceAll(s, "'", "'\\''") + "'"
}
