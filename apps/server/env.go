package main

import (
	"bufio"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// Read literal settings without evaluating shell code or changing the process environment.
func readEnvFile() (map[string]string, string, error) {
	path := filepath.Join("apps", "server", ".env")
	file, err := os.Open(path)
	if errors.Is(err, os.ErrNotExist) {
		path = ".env"
		file, err = os.Open(path)
	}
	if errors.Is(err, os.ErrNotExist) {
		return nil, "", nil
	}
	if err != nil {
		return nil, "", errors.New("cannot open .env")
	}
	defer file.Close()

	values := make(map[string]string)
	scanner := bufio.NewScanner(file)
	for line := 1; scanner.Scan(); line++ {
		text := strings.TrimSpace(scanner.Text())
		if text == "" || strings.HasPrefix(text, "#") {
			continue
		}
		key, value, found := strings.Cut(text, "=")
		key, value = strings.TrimSpace(key), strings.TrimSpace(value)
		if !found || key == "" || strings.ContainsAny(key, " \t") {
			return nil, "", fmt.Errorf("invalid .env entry at line %d", line)
		}
		if strings.HasPrefix(value, "'") || strings.HasPrefix(value, "\"") {
			if len(value) < 2 || value[0] != value[len(value)-1] {
				return nil, "", fmt.Errorf("invalid .env entry at line %d", line)
			}
			value = value[1 : len(value)-1]
		}
		values[key] = value
	}
	if scanner.Err() != nil {
		return nil, "", errors.New("cannot read .env")
	}
	return values, filepath.Dir(path), nil
}
