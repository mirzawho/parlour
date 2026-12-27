package catauth

import (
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
			w.Header().Set("Content-Type", "image/png")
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
