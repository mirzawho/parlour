package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func TestFrontend(t *testing.T) {
	files := fstest.MapFS{
		"index.html":                 {Data: []byte("home")},
		"games/index.html":           {Data: []byte("shelf")},
		"klondike/table/index.html":  {Data: []byte("table")},
		"klondike/table/index.txt":   {Data: []byte("route data")},
		"_next/static/chunks/app.js": {Data: []byte("js")},
		"_next/static/css/abc.css":   {Data: []byte("css")},
		"fonts/a.woff2":              {Data: []byte("font")},
		"audio/a.m4a":                {Data: []byte("0123456789")},
		"audio/b.mp3":                {Data: []byte("music")},
		"icon.svg":                   {Data: []byte("icon")},
		"sw.js":                      {Data: []byte("worker")},
		"precache-manifest.js":       {Data: []byte("manifest")},
		"manifest.webmanifest":       {Data: []byte("json")},
		"api/v1/me/index.html":       {Data: []byte("private")},
	}
	handler := frontend(files)
	r := httptest.NewRecorder()
	handler.ServeHTTP(r, httptest.NewRequest("POST", "/api/v1/me/", nil))
	if r.Code != 404 || r.Header().Get("Cache-Control") != "private, no-store" {
		t.Fatalf("unexpected API response: %d %v", r.Code, r.Header())
	}
	for _, tc := range []struct{ path, body, mime, cache string }{
		{"/", "home", "text/html", "no-cache"},
		{"/games/", "shelf", "text/html", "no-cache"},
		{"/klondike/table/?fresh=1", "table", "text/html", "no-cache"},
		{"/klondike/table/index.txt", "route data", "text/plain", "no-cache"},
		{"/_next/static/chunks/app.js", "js", "text/javascript", "immutable"},
		{"/_next/static/css/abc.css", "css", "text/css", "immutable"},
		{"/fonts/a.woff2", "font", "font/woff2", "no-cache"},
		{"/audio/a.m4a", "0123456789", "audio/mp4", "no-cache"},
		{"/audio/b.mp3", "music", "audio/mpeg", "no-cache"},
		{"/icon.svg", "icon", "image/svg+xml", "no-cache"},
		{"/sw.js", "worker", "text/javascript", "no-cache"},
		{"/precache-manifest.js", "manifest", "text/javascript", "no-cache"},
		{"/manifest.webmanifest", "json", "application/manifest+json", "no-cache"},
	} {
		t.Run(tc.path, func(t *testing.T) {
			r := httptest.NewRecorder()
			handler.ServeHTTP(r, httptest.NewRequest("GET", tc.path, nil))
			if r.Code != 200 || r.Body.String() != tc.body || !strings.HasPrefix(r.Header().Get("Content-Type"), tc.mime) || !strings.Contains(r.Header().Get("Cache-Control"), tc.cache) {
				t.Fatalf("response: %d %q %v", r.Code, r.Body.String(), r.Header())
			}
		})
	}
	for _, path := range []string{"/missing/", "/games/nonexistent.js", "/api", "/api/v1/me/", "/api%2Fv1/me/", "/../index.html", "/games/%2e%2e/index.html", "/_next/static/"} {
		r := httptest.NewRecorder()
		handler.ServeHTTP(r, httptest.NewRequest("GET", path, nil))
		if r.Code != 404 || strings.Contains(r.Header().Get("Content-Type"), "text/html") || !strings.Contains(r.Header().Get("Cache-Control"), "no-store") {
			t.Errorf("%s: %d %v", path, r.Code, r.Header())
		}
	}
	req := httptest.NewRequest("GET", "/audio/a.m4a", nil)
	req.Header.Set("Range", "bytes=2-5")
	r = httptest.NewRecorder()
	handler.ServeHTTP(r, req)
	if r.Code != http.StatusPartialContent || r.Body.String() != "2345" || r.Header().Get("Content-Range") != "bytes 2-5/10" {
		t.Fatalf("range: %d %q %v", r.Code, r.Body.String(), r.Header())
	}
	r = httptest.NewRecorder()
	handler.ServeHTTP(r, httptest.NewRequest("HEAD", "/games/", nil))
	if r.Code != 200 || r.Body.Len() != 0 || r.Header().Get("Content-Length") != "5" {
		t.Fatal("HEAD did not return the page headers only")
	}
}
