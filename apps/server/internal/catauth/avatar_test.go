package catauth

import (
	"encoding/json"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestAvatar(t *testing.T) {
	api, repo := testAPI(t)
	for _, raw := range []string{"http://cat.example/x", "https://cat.example.other/x", "https://127.0.0.1/x", "https://cat.example/botABC/file", "https://cat.example/%2e%2e/x", "https://cat.example/x?q=1", "https://cat.example/fixture%3Abot", "https://api.telegram.org/photo.jpg", "https://cat.example/%252e%252e/"} {
		if api.allowedPhoto(raw) {
			t.Fatal("untrusted photo URL accepted")
		}
	}
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Cookie") != "" || r.Header.Get("Authorization") != "" {
			t.Error("credentials forwarded")
		}
		switch r.URL.Path {
		case "/redirect":
			http.Redirect(w, r, "/valid", http.StatusFound)
		case "/svg":
			w.Header().Set("Content-Type", "image/svg+xml")
			w.Write([]byte("<svg/>"))
		case "/oversize":
			w.Header().Set("Content-Type", "image/png")
			w.Write(make([]byte, maxAvatarBytes+1))
		default:
			w.Header().Set("Content-Type", "image/png; charset=binary")
			png.Encode(w, image.NewRGBA(image.Rect(0, 0, 1, 1)))
		}
	}))
	defer server.Close()
	api.photoOrigin = server.URL
	api.client.Transport = server.Client().Transport
	call(t, api, repo, "GET", avatarPath, "", "", nil, 401)
	for _, path := range []string{"/valid", "/redirect", "/svg", "/oversize"} {
		user := `{"id":5,"first_name":"A","photo_url":"` + server.URL + path + `"}`
		res := call(t, api, repo, "POST", loginPath, launch(user, fixtureTime), fixtureOrigin, nil, 200)
		if strings.Contains(res.Body.String(), server.URL) {
			t.Fatal("photo origin exposed")
		}
		status := 404
		if path == "/valid" {
			status = 200
		}
		res = call(t, api, repo, "GET", avatarPath, "", "", res.Result().Cookies()[0], status)
		if status == 200 && res.Header().Get("Content-Type") != "image/png" {
			t.Fatal("missing image")
		}
	}
}

func TestAppPhoto(t *testing.T) {
	const file = "images/fixture.jpg"
	for _, tc := range []struct {
		name, reply string
		status      int
	}{
		{"available", `{"ok":true,"result":{"id":9007199254740993,"photo_id":"images/fixture.jpg"}}`, 200},
		{"denied", `{"ok":false}`, 403},
		{"missing", `{"ok":true,"result":{"id":9007199254740993}}`, 200},
		{"other user", `{"ok":true,"result":{"id":42,"photo_id":"images/fixture.jpg"}}`, 200},
		{"traversal", `{"ok":true,"result":{"id":9007199254740993,"photo_id":"../other.jpg"}}`, 200},
		{"wrong file", `{"ok":true,"result":{"id":9007199254740993,"photo_id":"other.jpg"}}`, 200},
	} {
		t.Run(tc.name, func(t *testing.T) {
			api, repo := testAPI(t)
			allowLookup := false
			api.client.Transport = roundTrip(func(req *http.Request) (*http.Response, error) {
				if !allowLookup {
					t.Fatal("unexpected lookup on forged launch or explicit removal")
				}
				if req.URL.Host != "cat.example" || req.Header.Get("Cookie") != "" {
					t.Fatal("invalid outbound request")
				}
				w := httptest.NewRecorder()
				switch req.URL.Path {
				case "/bot" + fixtureToken + "/getAppUser":
					var input struct {
						ID int64 `json:"user_id"`
					}
					if json.NewDecoder(req.Body).Decode(&input) != nil || input.ID != 9007199254740993 {
						t.Fatal("unverified lookup")
					}
					w.WriteHeader(tc.status)
					w.WriteString(tc.reply)
				case "/bot" + fixtureToken + "/getFile":
					if tc.name != "available" && tc.name != "wrong file" {
						t.Fatal("unexpected file request")
					}
					w.WriteString(`{"ok":true,"result":{"file_id":"images/fixture.jpg","file_path":"images/fixture.jpg","file_size":100}}`)
				case "/file/bot" + fixtureToken + "/" + file:
					if tc.name != "available" {
						t.Fatal("unverified download")
					}
					w.Header().Set("Content-Type", "image/png")
					png.Encode(w, image.NewRGBA(image.Rect(0, 0, 1, 1)))
				default:
					t.Fatal("unexpected endpoint")
				}
				return w.Result(), nil
			})
			call(t, api, repo, "POST", loginPath, launch(fixtureUser, fixtureTime)+"&x=1", fixtureOrigin, nil, 401)
			allowLookup = true
			rec := call(t, api, repo, "POST", loginPath, launch(fixtureUser, fixtureTime), fixtureOrigin, nil, 200)
			cookie := rec.Result().Cookies()[0]
			if strings.Contains(rec.Body.String(), file) {
				t.Fatal("file path leaked")
			}
			want := 404
			if tc.name == "available" {
				want = 200
				if !strings.Contains(rec.Body.String(), avatarPath) {
					t.Fatal("missing authenticated route")
				}
			}
			call(t, api, repo, "GET", avatarPath, "", "", cookie, want)
			allowLookup = false
			replaced := call(t, api, repo, "POST", loginPath, launch(`{"id":42,"first_name":"B","photo_url":null}`, fixtureTime), fixtureOrigin, cookie, 200)
			call(t, api, repo, "GET", avatarPath, "", "", replaced.Result().Cookies()[0], 404)
		})
	}
}
