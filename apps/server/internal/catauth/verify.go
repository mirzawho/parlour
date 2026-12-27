// Package catauth implements the opt-in Telegram Mini App compatibility contract.
package catauth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/url"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/mirzawho/parlour/apps/server/internal/users"
)

const maxLaunchAge = 5 * time.Minute

var (
	launchKey  = regexp.MustCompile(`^[A-Za-z0-9_]+$`)
	errLaunch  = errors.New("invalid launch")
	errExpired = errors.New("expired launch")
)

type identity struct {
	users.User
	photoPresent bool
}

func sign(key, data []byte) []byte {
	mac := hmac.New(sha256.New, key)
	mac.Write(data)
	return mac.Sum(nil)
}

// Verify decoded values exactly once, before interpreting any identity data.
func verify(raw, token string, now time.Time) (identity, error) {
	fields, err := url.ParseQuery(raw)
	if err != nil || len(fields) > 64 || token == "" {
		return identity{}, errLaunch
	}
	names := make([]string, 0, len(fields))
	for key, values := range fields {
		if len(values) != 1 || !launchKey.MatchString(key) ||
			strings.ContainsAny(values[0], "\r\n\x00") || !utf8.ValidString(values[0]) {
			return identity{}, errLaunch
		}
		if key != "hash" {
			names = append(names, key)
		}
	}
	sort.Strings(names)
	lines := make([]string, len(names))
	for i, name := range names {
		lines[i] = name + "=" + fields.Get(name)
	}
	hash, err := hex.DecodeString(fields.Get("hash"))
	key := sign([]byte("WebAppData"), []byte(token))
	if err != nil || !hmac.Equal(hash, sign(key, []byte(strings.Join(lines, "\n")))) {
		return identity{}, errLaunch
	}
	stamp := fields.Get("auth_date")
	seconds, err := strconv.ParseInt(stamp, 10, 64)
	if err != nil || seconds <= 0 || strconv.FormatInt(seconds, 10) != stamp || seconds > now.Unix() {
		return identity{}, errLaunch
	}
	if now.Unix()-seconds > int64(maxLaunchAge/time.Second) {
		return identity{}, errExpired
	}
	return parseIdentity(fields.Get("user"))
}

func parseIdentity(raw string) (identity, error) {
	if !json.Valid([]byte(raw)) {
		return identity{}, errLaunch
	}
	decoder := json.NewDecoder(strings.NewReader(raw))
	start, err := decoder.Token()
	if err != nil || start != json.Delim('{') {
		return identity{}, errLaunch
	}
	fields := make(map[string]json.RawMessage)
	for decoder.More() {
		key, err := decoder.Token()
		name, ok := key.(string)
		if err != nil || !ok || fields[name] != nil {
			return identity{}, errLaunch
		}
		var value json.RawMessage
		if decoder.Decode(&value) != nil {
			return identity{}, errLaunch
		}
		fields[name] = value
	}
	var id identity
	var first, last string
	if json.Unmarshal(fields["id"], &id.ID) != nil || id.ID <= 0 ||
		json.Unmarshal(fields["first_name"], &first) != nil || strings.TrimSpace(first) == "" {
		return identity{}, errLaunch
	}
	if value := fields["last_name"]; value != nil && json.Unmarshal(value, &last) != nil {
		return identity{}, errLaunch
	}
	id.Fullname = strings.TrimSpace(strings.TrimSpace(first) + " " + strings.TrimSpace(last))
	if utf8.RuneCountInString(id.Fullname) > 256 || strings.IndexFunc(id.Fullname, func(r rune) bool {
		return unicode.IsControl(r) || unicode.Is(unicode.Bidi_Control, r) || r == unicode.ReplacementChar
	}) >= 0 {
		return identity{}, errLaunch
	}
	if value, present := fields["photo_url"]; present {
		id.photoPresent = true
		var photo string
		if json.Unmarshal(value, &photo) != nil {
			return identity{}, errLaunch
		}
		if photo != "" {
			id.Avatar = &photo
		}
	}
	return id, nil
}
