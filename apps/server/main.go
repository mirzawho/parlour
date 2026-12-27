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

	"github.com/mirzawho/parlour/apps/server/internal/catauth"
	"github.com/mirzawho/parlour/apps/server/internal/catbot"
	"github.com/mirzawho/parlour/apps/server/internal/users"
)

type config struct {
	address  string
	database string
	bot      *catbot.Client
	account  *catauth.API
}

func loadConfig() (config, error) {
	settings, envDir, err := readEnvFile()
	if err != nil {
		return config{}, err
	}
	get := func(key string) string {
		if value, ok := os.LookupEnv(key); ok {
			return value
		}
		return settings[key]
	}
	cfg := config{address: get("HTTP_ADDR"), database: get("DATABASE_PATH")}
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
	if _, overridden := os.LookupEnv("DATABASE_PATH"); !overridden && !filepath.IsAbs(path) {
		cfg.database = filepath.Join(envDir, path)
	}
	mode, authMode := get("CAT_BOT_MODE"), get("CAT_AUTH_MODE")
	token := get("BOT_TOKEN")
	if mode == "" && authMode == "" && token == "" {
		return cfg, nil
	}
	if mode != "telegram-compatible" && (mode != "" || authMode == "") {
		return config{}, errors.New("invalid CAT_BOT_MODE")
	}
	if authMode != "" && authMode != "telegram-compatible" {
		return config{}, errors.New("invalid CAT_AUTH_MODE")
	}
	origin := get("BOT_API_BASE_URL")
	if origin == "" {
		origin = "https://cr0.ir"
	}
	app := get("MINI_APP_URL")
	client, err := catbot.New(origin, token, app)
	if err != nil {
		return config{}, err
	}
	if mode != "" {
		cfg.bot = client
	}
	if authMode != "" {
		cfg.account, err = catauth.New(token, get("CAT_SESSION_SECRET"), app, origin)
	}
	return cfg, err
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
	return serve(ctx, listener, cfg)
}

func serve(ctx context.Context, listener net.Listener, cfg config) error {
	files, closeFiles, err := webFiles()
	if err != nil {
		return errors.New("frontend initialization failed")
	}
	defer closeFiles()
	repo, err := users.Open(ctx, cfg.database)
	if err != nil {
		return errors.New("database initialization failed")
	}
	mux := http.NewServeMux()
	mux.Handle("/", frontend(files))
	if cfg.account != nil {
		mux.Handle("/api/v1/", cfg.account.Handler(repo))
	}
	mux.HandleFunc("GET /health", func(w http.ResponseWriter, _ *http.Request) {
		io.WriteString(w, "ok\n")
	})
	server := &http.Server{Handler: mux, ReadHeaderTimeout: 5 * time.Second, IdleTimeout: 60 * time.Second}
	done := make(chan error, 1)
	go func() { done <- server.Serve(listener) }()
	botCtx, stopBot := context.WithCancel(ctx)
	botDone := make(chan struct{})
	if cfg.bot != nil {
		go func() {
			defer close(botDone)
			cfg.bot.Run(botCtx)
		}()
	} else {
		close(botDone)
	}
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
	stopBot()
	<-botDone
	if repo.Close() != nil {
		return errors.New("database close failed")
	}
	return err
}
