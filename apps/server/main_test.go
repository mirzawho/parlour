package main

import (
	"context"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestService(t *testing.T) {
	ctx, cancel := context.WithCancel(t.Context())
	defer cancel()
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	path := filepath.Join(t.TempDir(), "data", "users.db")
	done := make(chan error, 1)
	go func() { done <- serve(ctx, listener, config{database: path}) }()
	client := &http.Client{Timeout: 5 * time.Second}
	for _, test := range []struct {
		method, path string
		status       int
	}{{"GET", "/health", 200}, {"POST", "/health", 405}, {"GET", "/api/users", 404}} {
		req, err := http.NewRequestWithContext(ctx, test.method, "http://"+listener.Addr().String()+test.path, nil)
		if err != nil {
			t.Fatal(err)
		}
		response, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		body, err := io.ReadAll(response.Body)
		response.Body.Close()
		if err != nil || response.StatusCode != test.status || (test.status == 200 && string(body) != "ok\n") {
			t.Fatalf("%s %s: %d, %q, %v", test.method, test.path, response.StatusCode, body, err)
		}
	}
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(6 * time.Second):
		t.Fatal("shutdown timed out")
	}
}

func TestEnvFile(t *testing.T) {
	t.Chdir(t.TempDir())
	for _, key := range []string{"HTTP_ADDR", "DATABASE_PATH", "CAT_BOT_MODE", "CAT_AUTH_MODE", "BOT_TOKEN", "BOT_API_BASE_URL", "MINI_APP_URL"} {
		t.Setenv(key, "")
		if err := os.Unsetenv(key); err != nil {
			t.Fatal(err)
		}
	}
	const settings = "# Local server\r\nHTTP_ADDR=127.0.0.1:8080\r\nDATABASE_PATH=\"data/my users.db\"\r\n"
	if err := os.WriteFile(".env", []byte(settings), 0600); err != nil {
		t.Fatal(err)
	}
	cfg, err := loadConfig()
	if err != nil || cfg.address != "127.0.0.1:8080" || cfg.database != "data/my users.db" || cfg.bot != nil {
		t.Fatal("expected HTTP-only configuration from .env")
	}
	t.Setenv("HTTP_ADDR", "127.0.0.1:9090")
	cfg, err = loadConfig()
	if err != nil || cfg.address != "127.0.0.1:9090" || cfg.database != "data/my users.db" {
		t.Fatal("expected process environment to override only HTTP_ADDR")
	}
	t.Setenv("HTTP_ADDR", "")
	if _, err := loadConfig(); err == nil {
		t.Fatal("empty environment override must reach validation")
	}
}

func TestInvalidEnvFile(t *testing.T) {
	t.Chdir(t.TempDir())
	t.Setenv("HTTP_ADDR", "127.0.0.1:8080")
	t.Setenv("DATABASE_PATH", "data/users.db")
	if err := os.WriteFile(".env", []byte("HTTP_ADDR=127.0.0.1:8080\nmalformed\n"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err := loadConfig(); err == nil || strings.Contains(err.Error(), "malformed") {
		t.Fatal("expected a redacted error for malformed .env")
	}
}

func TestServerEnvFromRepositoryRoot(t *testing.T) {
	t.Chdir(t.TempDir())
	for _, key := range []string{"HTTP_ADDR", "DATABASE_PATH"} {
		t.Setenv(key, "")
		if err := os.Unsetenv(key); err != nil {
			t.Fatal(err)
		}
	}
	t.Setenv("CAT_BOT_MODE", "")
	t.Setenv("CAT_AUTH_MODE", "")
	t.Setenv("BOT_TOKEN", "")
	if err := os.MkdirAll("apps/server", 0700); err != nil {
		t.Fatal(err)
	}
	settings := []byte("HTTP_ADDR=127.0.0.1:8080\nDATABASE_PATH=../../data/users.db\n")
	if err := os.WriteFile("apps/server/.env", settings, 0600); err != nil {
		t.Fatal(err)
	}
	fromRoot, err := loadConfig()
	if err != nil || fromRoot.database != "data/users.db" {
		t.Fatal("expected the server .env to resolve the existing root database")
	}
	t.Chdir("apps/server")
	fromServer, err := loadConfig()
	if err != nil || fromServer.database != "../../data/users.db" {
		t.Fatal("expected the same database from the server directory")
	}
}

func TestConfig(t *testing.T) {
	t.Setenv("CAT_AUTH_MODE", "")
	t.Setenv("CAT_BOT_MODE", "")
	t.Setenv("BOT_TOKEN", "")
	t.Setenv("HTTP_ADDR", "127.0.0.1:8080")
	t.Setenv("DATABASE_PATH", "data/users.db")
	if _, err := loadConfig(); err != nil {
		t.Fatal(err)
	}
	for _, bad := range []string{"", ":0", "bad", ":65536"} {
		t.Setenv("HTTP_ADDR", bad)
		if _, err := loadConfig(); err == nil {
			t.Fatalf("accepted %q", bad)
		}
	}
	t.Setenv("HTTP_ADDR", ":8080")
	for _, bad := range []string{"", "  ", ":memory:", "data/"} {
		t.Setenv("DATABASE_PATH", bad)
		if _, err := loadConfig(); err == nil {
			t.Fatalf("accepted %q", bad)
		}
	}
}

func TestBotConfig(t *testing.T) {
	t.Setenv("CAT_AUTH_MODE", "")
	t.Setenv("HTTP_ADDR", "127.0.0.1:8080")
	t.Setenv("DATABASE_PATH", "data/users.db")
	t.Setenv("BOT_API_BASE_URL", "")
	t.Setenv("CAT_BOT_MODE", "")
	t.Setenv("BOT_TOKEN", "")
	t.Setenv("MINI_APP_URL", "https://game.example/")
	if cfg, err := loadConfig(); err != nil || cfg.bot != nil {
		t.Fatal("HTTP-only mode should work without a token")
	}
	t.Setenv("BOT_TOKEN", "test:fixture")
	if _, err := loadConfig(); err == nil {
		t.Fatal("bot started without an explicit compatibility mode")
	}
	t.Setenv("CAT_BOT_MODE", "telegram-compatible")
	if cfg, err := loadConfig(); err != nil || cfg.bot == nil {
		t.Fatal("compatibility mode did not initialize")
	}
	t.Setenv("BOT_API_BASE_URL", "https://api.telegram.org")
	if _, err := loadConfig(); err == nil {
		t.Fatal("accepted an official Telegram origin")
	}
}

func TestAccountConfig(t *testing.T) {
	t.Setenv("HTTP_ADDR", "127.0.0.1:8080")
	t.Setenv("DATABASE_PATH", "data/users.db")
	t.Setenv("BOT_API_BASE_URL", "")
	t.Setenv("CAT_BOT_MODE", "")
	t.Setenv("BOT_TOKEN", "test:fixture")
	t.Setenv("MINI_APP_URL", "https://game.example/")
	t.Setenv("CAT_AUTH_MODE", "telegram-compatible")
	t.Setenv("CAT_SESSION_SECRET", "")
	if _, err := loadConfig(); err == nil {
		t.Fatal("missing session key accepted")
	}
	t.Setenv("CAT_SESSION_SECRET", "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef")
	if cfg, err := loadConfig(); err != nil || cfg.account == nil || cfg.bot != nil {
		t.Fatal("account mode should not require polling")
	}
	t.Setenv("CAT_BOT_MODE", "telegram-compatible")
	if cfg, err := loadConfig(); err != nil || cfg.account == nil || cfg.bot == nil {
		t.Fatal("combined account and bot mode failed")
	}
	t.Setenv("CAT_AUTH_MODE", "other")
	if _, err := loadConfig(); err == nil {
		t.Fatal("unsupported mode accepted")
	}
}
