package catauth

import (
	"bytes"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"net/http"
	"net/url"
	"strings"

	"github.com/mirzawho/parlour/apps/server/internal/users"
)

const maxAvatarBytes = 2 << 20

// Only signed, direct references on the configured Cat origin may be fetched.
// Bot API paths, bearer URLs and redirects must never reach the frontend.
func (a *API) allowedPhoto(raw string) bool {
	if len(raw) > 2048 || !strings.HasPrefix(raw, a.photoOrigin+"/") || strings.ContainsAny(raw, "?#\\") {
		return false
	}
	u, err := url.Parse(raw)
	if err != nil || u.Path == "/" || strings.ContainsAny(u.Path, "\\%\x00\r\n") || strings.Contains(u.Path, a.token) {
		return false
	}
	for _, part := range strings.Split(strings.TrimPrefix(u.Path, "/"), "/") {
		if part == "" || part == "." || part == ".." || strings.HasPrefix(strings.ToLower(part), "bot") {
			return false
		}
	}
	return true
}

func (a *API) avatar(w http.ResponseWriter, r *http.Request, u users.User) {
	if u.Avatar == nil || !a.allowedPhoto(*u.Avatar) {
		fail(w, 404, "avatar_unavailable")
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, *u.Avatar, nil)
	if err != nil {
		fail(w, 404, "avatar_unavailable")
		return
	}
	res, err := a.client.Do(req)
	if err != nil {
		fail(w, 404, "avatar_unavailable")
		return
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK || res.ContentLength > maxAvatarBytes {
		fail(w, 404, "avatar_unavailable")
		return
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, maxAvatarBytes+1))
	if err != nil || len(data) > maxAvatarBytes {
		fail(w, 404, "avatar_unavailable")
		return
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 4096 || cfg.Height > 4096 ||
		(format != "jpeg" && format != "png") || res.Header.Get("Content-Type") != "image/"+format {
		fail(w, 404, "avatar_unavailable")
		return
	}
	w.Header().Set("Content-Type", "image/"+format)
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	w.Write(data)
}
