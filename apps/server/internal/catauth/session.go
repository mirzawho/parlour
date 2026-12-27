package catauth

import (
	"crypto/hmac"
	"encoding/hex"
	"net/http"
	"strconv"
	"strings"
	"time"
)

const (
	cookieName = "__Host-parlour"
	sessionTTL = 8 * time.Hour
)

func sessionCookie(value string, expires time.Time, age int) *http.Cookie {
	return &http.Cookie{Name: cookieName, Value: value, Path: "/", Expires: expires, MaxAge: age,
		HttpOnly: true, Secure: true, SameSite: http.SameSiteLaxMode}
}

func clearSession(w http.ResponseWriter) {
	http.SetCookie(w, sessionCookie("", time.Unix(0, 0), -1))
}

func (a *API) issueSession(w http.ResponseWriter, id int64) {
	end := a.now().Add(sessionTTL)
	claims := strconv.FormatInt(id, 10) + "." + strconv.FormatInt(end.Unix(), 10)
	value := claims + "." + hex.EncodeToString(sign(a.secret, []byte(claims)))
	http.SetCookie(w, sessionCookie(value, end, int(sessionTTL/time.Second)))
}

func (a *API) session(r *http.Request) (int64, bool) {
	cookies := r.CookiesNamed(cookieName)
	if len(cookies) != 1 || len(cookies[0].Value) > 120 {
		return 0, false
	}
	value := cookies[0].Value
	split := strings.LastIndexByte(value, '.')
	if split < 0 {
		return 0, false
	}
	claims := value[:split]
	proof, err := hex.DecodeString(value[split+1:])
	if err != nil || !hmac.Equal(proof, sign(a.secret, []byte(claims))) {
		return 0, false
	}
	idText, expiryText, ok := strings.Cut(claims, ".")
	if !ok {
		return 0, false
	}
	id, err := strconv.ParseInt(idText, 10, 64)
	expiry, err2 := strconv.ParseInt(expiryText, 10, 64)
	return id, err == nil && err2 == nil && id > 0 && expiry > a.now().Unix()
}
