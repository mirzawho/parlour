package catauth

import (
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"mime"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/mirzawho/parlour/apps/server/internal/users"
)

const (
	loginPath      = "/api/v1/auth/cat"
	mePath         = "/api/v1/me"
	avatarPath     = "/api/v1/me/avatar"
	maxLaunchBytes = 16 << 10
)

type API struct {
	token       string
	secret      []byte
	origin      string
	photoOrigin string
	now         func() time.Time
	client      *http.Client
}

func New(token, secret, app, base string) (*API, error) {
	key, err := hex.DecodeString(secret)
	if err != nil || len(key) != 32 || token == "" || strings.EqualFold(secret, token) {
		return nil, errors.New("CAT_SESSION_SECRET must be a separate 32-byte hex key")
	}
	origin, err := httpsOrigin(app)
	if err != nil {
		return nil, errors.New("invalid MINI_APP_URL")
	}
	photoOrigin, err := httpsOrigin(base)
	if err != nil {
		return nil, errors.New("invalid BOT_API_BASE_URL")
	}
	return &API{
		token: token, secret: key, origin: origin, photoOrigin: photoOrigin, now: time.Now,
		client: &http.Client{Timeout: 5 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }},
	}, nil
}

func httpsOrigin(raw string) (string, error) {
	u, err := url.Parse(raw)
	if err != nil || u.Scheme != "https" || u.User != nil || u.Hostname() == "" {
		return "", errLaunch
	}
	host := strings.TrimRight(strings.ToLower(u.Hostname()), ".")
	if host == "telegram.org" || strings.HasSuffix(host, ".telegram.org") {
		return "", errLaunch
	}
	origin := "https://" + strings.ToLower(u.Host)
	return strings.TrimSuffix(origin, ":443"), nil
}

func (a *API) Handler(repo *users.Repository) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "private, no-store")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Type", "application/json")
		if r.URL.RawQuery != "" || r.URL.ForceQuery || r.URL.EscapedPath() != r.URL.Path {
			fail(w, 400, "invalid_request")
			return
		}
		origin := r.Header.Get("Origin")
		site := r.Header.Get("Sec-Fetch-Site")
		if len(r.Header.Values("Origin")) > 1 || (origin != "" && origin != a.origin) ||
			(site != "" && site != "same-origin" && site != "none") || (r.Method == http.MethodPost && origin != a.origin) {
			fail(w, 403, "origin_rejected")
			return
		}
		switch r.URL.Path {
		case loginPath:
			if r.Method != http.MethodPost {
				method(w, "POST")
				return
			}
			a.login(w, r, repo)
		case mePath, avatarPath:
			if r.Method != http.MethodGet {
				method(w, "GET")
				return
			}
			id, ok := a.session(r)
			if !ok {
				fail(w, 401, "session_required")
				return
			}
			user, err := repo.GetByID(r.Context(), id)
			if errors.Is(err, users.ErrNotFound) {
				fail(w, 401, "session_required")
				return
			}
			if err != nil {
				fail(w, 500, "account_unavailable")
				return
			}
			if r.URL.Path == avatarPath {
				a.avatar(w, r, user)
				return
			}
			a.account(w, user)
		default:
			fail(w, 404, "not_found")
		}
	})
}

func (a *API) login(w http.ResponseWriter, r *http.Request, repo *users.Repository) {
	media, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil || media != "text/plain" {
		clearSession(w)
		fail(w, 415, "invalid_content_type")
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxLaunchBytes))
	if err != nil {
		clearSession(w)
		fail(w, 400, "invalid_request")
		return
	}
	slog.Info("Cat launch data", "available", len(body) > 0)
	id, err := verify(string(body), a.token, a.now())
	if err != nil {
		code := "invalid_launch"
		if errors.Is(err, errExpired) {
			code = "expired_launch"
		}
		slog.Warn("Cat authentication rejected", "reason", code)
		clearSession(w)
		fail(w, 401, code)
		return
	}
	slog.Info("Cat authentication verified")
	slog.Info("Cat launch photo", "present", id.photoPresent, "available", id.Avatar != nil)
	if !id.photoPresent {
		id.Avatar = a.appPhoto(r.Context(), id.ID)
		id.photoPresent = id.Avatar != nil
	} else if id.Avatar != nil && !a.allowedPhoto(*id.Avatar) {
		id.Avatar = nil
		id.photoPresent = false
		slog.Info("Cat photo unavailable", "reason", "untrusted_reference")
	}
	user, err := repo.SyncAccount(r.Context(), id.User, id.photoPresent)
	if err != nil {
		slog.Error("Cat account synchronization failed")
		clearSession(w)
		fail(w, 500, "account_unavailable")
		return
	}
	slog.Info("Cat account synchronized", "photo_available", a.photoURL(user.Avatar) != "")
	a.issueSession(w, user.ID)
	slog.Info("Cat session issued")
	a.account(w, user)
}

func (a *API) account(w http.ResponseWriter, u users.User) {
	var avatar *string
	if a.photoURL(u.Avatar) != "" {
		path := avatarPath
		avatar = &path
	}
	json.NewEncoder(w).Encode(struct {
		ID       string  `json:"user_id"`
		Fullname string  `json:"fullname"`
		Avatar   *string `json:"avatar"`
	}{strconv.FormatInt(u.ID, 10), u.Fullname, avatar})
}

func method(w http.ResponseWriter, allowed string) {
	w.Header().Set("Allow", allowed)
	fail(w, 405, "method_not_allowed")
}

func fail(w http.ResponseWriter, status int, code string) {
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": code})
}
