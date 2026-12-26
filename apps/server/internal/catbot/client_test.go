package catbot

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

const token = "test:fixture"
const app = "https://game.example/"

func mock(t *testing.T, handler http.HandlerFunc) *Client {
	t.Helper()
	server := httptest.NewTLSServer(handler)
	t.Cleanup(server.Close)
	c, err := New(server.URL, token, app)
	if err != nil {
		t.Fatal(err)
	}
	c.http.Transport = server.Client().Transport
	return c
}

func TestLaunchAndOffsets(t *testing.T) {
	var polls, sends atomic.Int32
	ctx, cancel := context.WithTimeout(t.Context(), 5*time.Second)
	defer cancel()
	c := mock(t, func(w http.ResponseWriter, r *http.Request) {
		if r.Method != "POST" || r.Header.Get("Content-Type") != "application/json" {
			t.Error("expected JSON POST")
		}
		switch r.URL.Path {
		case "/bot" + token + "/getUpdates":
			var req struct {
				Offset  int64
				Timeout int
			}
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil || req.Timeout <= 0 {
				t.Error("invalid poll")
			}
			switch polls.Add(1) {
			case 1:
				if req.Offset != 0 {
					t.Error("initial offset")
				}
				http.Error(w, "retry", 503)
			case 2:
				if req.Offset != 0 {
					t.Error("offset advanced on failure")
				}
				io.WriteString(w, `{"ok":true,"result":[{"update_id":7,"message":{"text":"/start","chat":{"id":9007199254740993,"type":"private"}}},{"update_id":7,"message":{"text":"/start","chat":{"id":1,"type":"private"}}},{"update_id":8,"message":{"text":"/help","chat":{"id":1,"type":"private"}}},{"update_id":9,"message":{"text":"/start","chat":{"id":1,"type":"group"}}}]}`)
			case 3:
				if req.Offset != 10 {
					t.Errorf("next offset %d", req.Offset)
				}
				cancel()
			default:
				t.Error("unexpected poll")
			}
		case "/bot" + token + "/sendMessage":
			sends.Add(1)
			var msg struct {
				ChatID int64 `json:"chat_id"`
				Text   string
				Markup struct {
					Buttons [][]struct {
						Text   string
						WebApp struct{ URL string } `json:"web_app"`
					} `json:"inline_keyboard"`
				} `json:"reply_markup"`
			}
			if err := json.NewDecoder(r.Body).Decode(&msg); err != nil || msg.ChatID != 9007199254740993 || !strings.Contains(msg.Text, "خوش") || len(msg.Markup.Buttons) != 1 || len(msg.Markup.Buttons[0]) != 1 {
				t.Error("invalid welcome")
				return
			}
			button := msg.Markup.Buttons[0][0]
			if button.Text != "شروع بازی" || button.WebApp.URL != app {
				t.Error("invalid launch button")
			}
			io.WriteString(w, `{"ok":true,"result":{"message_id":1}}`)
		default:
			t.Error("unexpected path")
		}
	})
	c.Run(ctx)
	if polls.Load() != 3 || sends.Load() != 1 || !errors.Is(ctx.Err(), context.Canceled) {
		t.Fatalf("polls %d sends %d: %v", polls.Load(), sends.Load(), ctx.Err())
	}
}

func TestFailedSendPreservesOffset(t *testing.T) {
	var sends atomic.Int32
	c := mock(t, func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/bot" + token + "/getUpdates":
			io.WriteString(w, `{"ok":true,"result":[{"update_id":5},{"update_id":6,"message":{"text":"/start","chat":{"id":1,"type":"private"}}}]}`)
		case "/bot" + token + "/sendMessage":
			if sends.Add(1) == 1 {
				http.Error(w, "retry", http.StatusServiceUnavailable)
				return
			}
			io.WriteString(w, `{"ok":true,"result":{"message_id":20}}`)
		default:
			t.Error("unexpected path")
		}
	})
	var offset int64
	if err := c.poll(t.Context(), &offset); err == nil || offset != 6 {
		t.Fatalf("failed send: offset %d, error %v", offset, err)
	}
	if err := c.poll(t.Context(), &offset); err != nil || offset != 7 || sends.Load() != 2 {
		t.Fatalf("retry: offset %d, error %v", offset, err)
	}
}

func TestFailuresAreBoundedAndRedacted(t *testing.T) {
	for _, body := range []string{
		`{"ok":false,"description":"` + token + `"}`,
		`{"ok":true,"result":null}`,
		`{"ok":true,"result":[]}` + strings.Repeat(" ", 2<<20),
		`{"ok":true,"result":[]}extra`,
		`{"ok":true,"result":[{}]}`,
		"invalid",
	} {
		c := mock(t, func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, body) })
		if err := c.poll(t.Context(), new(int64)); err == nil || strings.Contains(err.Error(), token) {
			t.Errorf("unexpected error: %v", err)
		}
	}
	var redirected atomic.Bool
	target := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { redirected.Store(true) }))
	defer target.Close()
	c := mock(t, func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, target.URL+r.URL.Path, http.StatusTemporaryRedirect)
	})
	if err := c.poll(t.Context(), new(int64)); err == nil || strings.Contains(err.Error(), token) || redirected.Load() {
		t.Fatal("redirect followed or credentials leaked")
	}
}

func TestCancelPolling(t *testing.T) {
	started := make(chan struct{})
	c := mock(t, func(w http.ResponseWriter, r *http.Request) {
		io.Copy(io.Discard, r.Body)
		close(started)
		select {
		case <-r.Context().Done():
		case <-time.After(3 * time.Second):
			t.Error("request was not canceled")
		}
	})
	ctx, cancel := context.WithTimeout(t.Context(), 3*time.Second)
	defer cancel()
	done := make(chan struct{})
	go func() { c.Run(ctx); close(done) }()
	select {
	case <-started:
		cancel()
	case <-ctx.Done():
		t.Fatal("poll did not start")
	}
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("poll did not stop")
	}
}

func TestConfiguration(t *testing.T) {
	for _, host := range []string{"http://example.test", "https://api.telegram.org", "https://API.TELEGRAM.ORG.:443", "https://cat.test/other", "https://cat.test?key=1", "https://user@cat.test"} {
		if _, err := New(host, token, app); err == nil {
			t.Errorf("accepted %s", host)
		}
	}
	for _, bad := range []string{"", "a/b", "a?b", "a b"} {
		if _, err := New("https://cr0.ir", bad, app); err == nil {
			t.Error("invalid token accepted")
		}
	}
	for _, bad := range []string{"", "http://app.test", "https://app.test/" + token} {
		if _, err := New("https://cr0.ir", token, bad); err == nil {
			t.Error("invalid app accepted")
		}
	}
	c, err := New("https://cr0.ir/", token, app)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(fmt.Sprint(c), token) {
		t.Fatal("client exposed credential")
	}
}
