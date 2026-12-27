package catauth

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/mirzawho/parlour/apps/server/internal/users"
)

const fixtureOrigin = "https://game.example"
const fixtureSecret = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"

func testAPI(t *testing.T) (*API, *users.Repository) {
	t.Helper()
	repo, err := users.Open(t.Context(), filepath.Join(t.TempDir(), "users.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { repo.Close() })
	api, err := New(fixtureToken, fixtureSecret, fixtureOrigin+"/launch", "https://cat.example")
	if err != nil {
		t.Fatal(err)
	}
	api.now = func() time.Time { return fixtureTime }
	// No fixture may send a signed account or token to a real service.
	api.client.Transport = roundTrip(func(*http.Request) (*http.Response, error) {
		return nil, http.ErrNotSupported
	})
	return api, repo
}

type roundTrip func(*http.Request) (*http.Response, error)

func (fn roundTrip) RoundTrip(r *http.Request) (*http.Response, error) { return fn(r) }

func call(t *testing.T, api *API, repo *users.Repository, method, path, body, origin string, cookie *http.Cookie, status int) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if method == http.MethodPost {
		req.Header.Set("Content-Type", "text/plain;charset=UTF-8")
	}
	if origin != "" {
		req.Header.Set("Origin", origin)
	}
	if cookie != nil {
		req.AddCookie(cookie)
	}
	rec := httptest.NewRecorder()
	api.Handler(repo).ServeHTTP(rec, req)
	if rec.Code != status || rec.Header().Get("Cache-Control") != "private, no-store" || strings.Contains(rec.Body.String(), fixtureToken) {
		t.Fatalf("unexpected response: %d for %s", rec.Code, path)
	}
	return rec
}

func TestAccount(t *testing.T) {
	api, repo := testAPI(t)
	const post = "/api/v1/auth/cat"
	const me = "/api/v1/me"
	call(t, api, repo, "GET", me, "", "", nil, 401)
	call(t, api, repo, "POST", post, launch(fixtureUser, fixtureTime), "", nil, 403)
	call(t, api, repo, "POST", post, strings.Repeat("x", maxLaunchBytes+1), fixtureOrigin, nil, 400)
	call(t, api, repo, "POST", post, launch(fixtureUser, fixtureTime.Add(-time.Hour)), fixtureOrigin, nil, 401)
	call(t, api, repo, "POST", post, launch(fixtureUser, fixtureTime), "https://other.example", nil, 403)
	call(t, api, repo, "POST", post, launch(fixtureUser, fixtureTime)+"&x=1", fixtureOrigin, nil, 401)
	if _, err := repo.GetByID(t.Context(), 9007199254740993); err != users.ErrNotFound {
		t.Fatal("unverified write")
	}
	login := func(user string, old *http.Cookie) *http.Cookie {
		res := call(t, api, repo, "POST", post, launch(user, fixtureTime), fixtureOrigin, old, 200)
		c := res.Result().Cookies()[0]
		if !c.HttpOnly || !c.Secure || c.SameSite != http.SameSiteLaxMode || c.Path != "/" || c.Domain != "" || c.MaxAge <= 0 {
			t.Fatal("unsafe session")
		}
		return c
	}
	cookie := login(fixtureUser, nil)
	oversize := call(t, api, repo, "POST", post, strings.Repeat("x", maxLaunchBytes+1), fixtureOrigin, cookie, 400)
	if oversize.Result().Cookies()[0].MaxAge >= 0 {
		t.Fatal("oversized launch left a previous account active")
	}
	badType := httptest.NewRequest("POST", post, strings.NewReader("bad"))
	badType.Header.Set("Origin", fixtureOrigin)
	badType.Header.Set("Content-Type", "application/json")
	badType.AddCookie(cookie)
	rec := httptest.NewRecorder()
	api.Handler(repo).ServeHTTP(rec, badType)
	if rec.Code != 415 || rec.Result().Cookies()[0].MaxAge >= 0 {
		t.Fatal("invalid content type left a previous account active")
	}
	if len(call(t, api, repo, "POST", post, "bad", "https://other.example", cookie, 403).Result().Cookies()) != 0 {
		t.Fatal("cross-origin request modified a session")
	}
	res := call(t, api, repo, "GET", me, "", "", cookie, 200)
	var result map[string]any
	if json.Unmarshal(res.Body.Bytes(), &result) != nil || len(result) != 3 || result["user_id"] != "9007199254740993" || result["fullname"] != "علی R+Z" || result["avatar"] != nil {
		t.Fatal("incorrect account response")
	}
	call(t, api, repo, "GET", me+"?user_id=2", "", "", cookie, 400)
	call(t, api, repo, "GET", me, "", "https://other.example", cookie, 403)
	invalid := *cookie
	invalid.Value = "9" + invalid.Value[strings.IndexByte(invalid.Value, '.'):]
	call(t, api, repo, "GET", me, "", "", &invalid, 401)
	rejected := call(t, api, repo, "POST", post, "bad", fixtureOrigin, cookie, 401)
	if rejected.Result().Cookies()[0].MaxAge >= 0 {
		t.Fatal("failed launch left a previous account active")
	}
	other := login(`{"id":9,"first_name":"A","photo_url":"https://cat.example/photo.jpg"}`, cookie)
	if !strings.Contains(call(t, api, repo, "GET", me, "", "", other, 200).Body.String(), `"user_id":"9"`) {
		t.Fatal("account switch failed")
	}
	login(`{"id":9,"first_name":"B"}`, other)
	u, err := repo.GetByID(t.Context(), 9)
	if err != nil || u.Fullname != "B" || u.Avatar == nil {
		t.Fatal("omitted photo erased")
	}
	login(`{"id":9,"first_name":"B","photo_url":"https://other.example/avatar"}`, other)
	u, err = repo.GetByID(t.Context(), 9)
	if err != nil || u.Avatar == nil || *u.Avatar != "https://cat.example/photo.jpg" {
		t.Fatal("untrusted photo reference replaced an existing photo")
	}
	login(`{"id":9,"first_name":"C","photo_url":null}`, other)
	u, err = repo.GetByID(t.Context(), 9)
	if err != nil || u.Avatar != nil {
		t.Fatal("explicit removal not applied")
	}
	api.now = func() time.Time { return fixtureTime.Add(24 * time.Hour) }
	call(t, api, repo, "GET", me, "", "", cookie, 401)
}
