package main

import (
	"context"
	"errors"
	"io"
	"log/slog"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/mirzawho/parlour/apps/server/internal/users"
)

type config struct {
	address  string
	database string
}

func loadConfig() (config, error) {
	cfg := config{address: os.Getenv("HTTP_ADDR"), database: os.Getenv("DATABASE_PATH")}
	_, port, err := net.SplitHostPort(cfg.address)
	number, portErr := strconv.ParseUint(port, 10, 16)
	if err != nil || portErr != nil || number == 0 || strings.TrimSpace(cfg.address) != cfg.address {
		return config{}, errors.New("invalid HTTP_ADDR")
	}
	path := cfg.database
	base := filepath.Base(path)
	if strings.TrimSpace(path) == "" || path == ":memory:" || strings.HasSuffix(path, string(os.PathSeparator)) || base == "." || base == ".." {
		return config{}, errors.New("invalid DATABASE_PATH")
	}
	return cfg, nil
}

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	err := run(ctx)
	stop()
	if err != nil {
		slog.Error(err.Error())
		os.Exit(1)
	}
}

func run(ctx context.Context) error {
	cfg, err := loadConfig()
	if err != nil {
		return err
	}
	listener, err := net.Listen("tcp", cfg.address)
	if err != nil {
		return errors.New("HTTP listen failed")
	}
	defer listener.Close()
	return serve(ctx, listener, cfg.database)
}

func serve(ctx context.Context, listener net.Listener, path string) error {
	files, closeFiles, err := webFiles()
	if err != nil {
		return errors.New("frontend initialization failed")
	}
	defer closeFiles()
	repo, err := users.Open(ctx, path)
	if err != nil {
		return errors.New("database initialization failed")
	}
	mux := http.NewServeMux()
	mux.Handle("/", frontend(files))
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		io.WriteString(w, "ok\n")
	})
	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	slog.Info("HTTP service started")
	select {
	case <-done:
		err = errors.New("HTTP service failed")
	case <-ctx.Done():
		shutdown, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		if server.Shutdown(shutdown) != nil {
			server.Close()
			err = errors.New("HTTP shutdown failed")
		}
		<-done
	}
	if repo.Close() != nil {
		return errors.New("database close failed")
	}
	return err
}
