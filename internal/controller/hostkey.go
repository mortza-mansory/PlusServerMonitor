package controller

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

func (c *Controller) knownHostsPath() (string, error) {
	if c.DataDir != "" {
		return filepath.Join(c.DataDir, "known_hosts.json"), nil
	}
	exe, err := os.Executable()
	if err != nil {
		return "", err
	}
	return filepath.Join(filepath.Dir(exe), "PlusServerMonitor-data", "known_hosts.json"), nil
}

func loadKnownHosts(path string) (map[string]string, error) {
	data, err := os.ReadFile(path)
	if os.IsNotExist(err) {
		return map[string]string{}, nil
	}
	if err != nil {
		return nil, err
	}
	hosts := map[string]string{}
	if err := json.Unmarshal(data, &hosts); err != nil {
		return nil, fmt.Errorf("known hosts file is damaged: %w", err)
	}
	return hosts, nil
}

func saveKnownHosts(path string, hosts map[string]string) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(hosts, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o600)
}

func checkKnownHost(hosts map[string]string, addr, fingerprint string) (bool, error) {
	known, ok := hosts[addr]
	if !ok {
		hosts[addr] = fingerprint
		return true, nil
	}
	if known != fingerprint {
		return false, fmt.Errorf("server identity changed for %s: pinned %s, presented %s; refusing to send the password", addr, known, fingerprint)
	}
	return false, nil
}
