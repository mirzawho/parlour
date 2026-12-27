package catauth

import (
	"bytes"
	"context"
	"encoding/json"
	"image"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"

	"github.com/mirzawho/parlour/apps/server/internal/users"
)

const maxAvatarBytes = 2 << 20

const filePrefix = "cat-file:"

var filePath = regexp.MustCompile(`^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*(/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*)*$`)

// Cat exposes photo_id only to authorized game bots. Treat it as a candidate
// file ID until getFile confirms the documented ID/path mapping.
func (a *API) appPhoto(ctx context.Context, id int64) *string {
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	var user struct {
		ID      int64  `json:"id"`
		PhotoID string `json:"photo_id"`
	}
	if !a.photoCall(ctx, "getAppUser", map[string]any{"user_id": id}, &user) || user.ID != id {
		slog.Info("Cat photo lookup unavailable", "stage", "app_user")
		return nil
	}
	if user.PhotoID == "" {
		slog.Info("Cat photo unavailable", "reason", "missing_photo_id")
		return nil
	}
	if !a.safeFile(user.PhotoID) {
		slog.Info("Cat photo unavailable", "reason", "invalid_photo_id")
		return nil
	}
	var file struct {
		ID   string `json:"file_id"`
		Path string `json:"file_path"`
		Size int64  `json:"file_size"`
	}
	if !a.photoCall(ctx, "getFile", map[string]string{"file_id": user.PhotoID}, &file) ||
		file.ID != user.PhotoID || file.Path != user.PhotoID || file.Size < 0 || file.Size > maxAvatarBytes {
		slog.Info("Cat photo lookup unavailable", "stage", "file")
		return nil
	}
	ref := filePrefix + file.Path
	return &ref
}

func (a *API) safeFile(path string) bool {
	return len(path) <= 512 && filePath.MatchString(path) && !strings.Contains(path, a.token)
}

func (a *API) photoCall(ctx context.Context, method string, args, result any) bool {
	body, err := json.Marshal(args)
	if err != nil {
		return false
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, a.photoOrigin+"/bot"+a.token+"/"+method, bytes.NewReader(body))
	if err != nil {
		return false
	}
	req.Header.Set("Content-Type", "application/json")
	res, err := a.client.Do(req)
	if err != nil {
		return false
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK {
		slog.Info("Cat photo API unavailable", "status", res.StatusCode)
		return false
	}
	const limit = 32 << 10
	data, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	var reply struct {
		OK     bool            `json:"ok"`
		Result json.RawMessage `json:"result"`
	}
	return err == nil && len(data) <= limit && json.Unmarshal(data, &reply) == nil &&
		reply.OK && json.Unmarshal(reply.Result, result) == nil
}

func (a *API) photoURL(ref *string) string {
	if ref == nil {
		return ""
	}
	if a.allowedPhoto(*ref) {
		return *ref
	}
	if path, ok := strings.CutPrefix(*ref, filePrefix); ok && a.safeFile(path) {
		return a.photoOrigin + "/file/bot" + a.token + "/" + path
	}
	return ""
}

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
	unavailable := func(reason string) {
		slog.Info("Cat avatar unavailable", "reason", reason)
		fail(w, 404, "avatar_unavailable")
	}
	photo := a.photoURL(u.Avatar)
	if photo == "" {
		unavailable("missing_reference")
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, photo, nil)
	if err != nil {
		unavailable("request")
		return
	}
	res, err := a.client.Do(req)
	if err != nil {
		unavailable("transport")
		return
	}
	defer res.Body.Close()
	if res.StatusCode != http.StatusOK || res.ContentLength > maxAvatarBytes {
		unavailable("status_or_size")
		return
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, maxAvatarBytes+1))
	if err != nil || len(data) > maxAvatarBytes {
		unavailable("read_or_size")
		return
	}
	cfg, format, err := image.DecodeConfig(bytes.NewReader(data))
	media, _, mediaErr := mime.ParseMediaType(res.Header.Get("Content-Type"))
	if err != nil || cfg.Width < 1 || cfg.Height < 1 || cfg.Width > 4096 || cfg.Height > 4096 ||
		(format != "jpeg" && format != "png") || mediaErr != nil || media != "image/"+format {
		unavailable("format")
		return
	}
	w.Header().Set("Content-Type", "image/"+format)
	w.Header().Set("Content-Security-Policy", "default-src 'none'; sandbox")
	w.Write(data)
	slog.Info("Cat avatar served")
}
