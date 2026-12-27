package catauth

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"net/url"
	"strconv"
	"strings"
	"testing"
	"time"
)

const fixtureToken = "fixture:bot"
const fixtureUser = `{"id":9007199254740993,"first_name":"علی","last_name":"R+Z"}`

var fixtureTime = time.Unix(1750000000, 0)

// Sign the original JSON bytes independently of the verifier.
func launch(user string, at time.Time) string {
	stamp := strconv.FormatInt(at.Unix(), 10)
	check := "auth_date=" + stamp + "\nquery_id=q+1\nuser=" + user
	key := hmac.New(sha256.New, []byte("WebAppData"))
	key.Write([]byte(fixtureToken))
	mac := hmac.New(sha256.New, key.Sum(nil))
	mac.Write([]byte(check))
	return "user=" + url.QueryEscape(user) + "&query_id=q%2B1&auth_date=" + stamp + "&hash=" + hex.EncodeToString(mac.Sum(nil))
}

func TestLaunch(t *testing.T) {
	const vector = "query_id=q%2B1&user=%7B%22id%22%3A42%2C%22first_name%22%3A%22A%22%7D&auth_date=1750000000&hash=979473d38aca87b4792c42ca46d26b0cb2f271eadc695090487f67d47b99e212"
	if id, err := verify(vector, fixtureToken, fixtureTime); err != nil || id.ID != 42 {
		t.Fatal("independent HMAC fixture rejected")
	}
	raw := launch(fixtureUser, fixtureTime)
	check := "auth_date=1750000000\nquery_id=q+1\nuser=" + fixtureUser + "\nx=1\nx2=2"
	key := sign([]byte("WebAppData"), []byte(fixtureToken))
	prefix := strings.Split(raw, "&hash=")[0] + "&x2=2&x=1&hash=" + hex.EncodeToString(sign(key, []byte(check)))
	if _, err := verify(prefix, fixtureToken, fixtureTime); err != nil {
		t.Fatal("prefix keys must be sorted before concatenation")
	}
	id, err := verify(raw, fixtureToken, fixtureTime)
	if err != nil || id.ID != 9007199254740993 || id.Fullname != "علی R+Z" || id.photoPresent {
		t.Fatal("verified identity lost precision or original text")
	}
	for name, bad := range map[string]string{
		"forged":         raw + "&extra=1",
		"wrong token":    launch(fixtureUser, fixtureTime),
		"duplicate":      raw + "&%75ser=other",
		"ambiguous":      raw + "&x=a%0Ab",
		"invalid escape": raw + "&x=%GG",
		"invalid hash":   "hash=bad&user=1&auth_date=1750000000",
		"stale":          launch(fixtureUser, fixtureTime.Add(-301*time.Second)),
		"future":         launch(fixtureUser, fixtureTime.Add(time.Second)),
		"duplicate JSON": launch(`{"id":1,"id":2,"first_name":"A"}`, fixtureTime),
		"overflow":       launch(`{"id":9223372036854775808,"first_name":"A"}`, fixtureTime),
		"fraction":       launch(`{"id":1.5,"first_name":"A"}`, fixtureTime),
		"negative":       launch(`{"id":-1,"first_name":"A"}`, fixtureTime),
		"empty name":     launch(`{"id":2,"first_name":" "}`, fixtureTime),
		"invalid JSON":   launch(`{"id":1,"first_name":"A"}{}`, fixtureTime),
		"bad photo":      launch(`{"id":1,"first_name":"A","photo_url":1}`, fixtureTime),
	} {
		t.Run(name, func(t *testing.T) {
			token := fixtureToken
			if name == "wrong token" {
				token = "wrong"
			}
			if _, err := verify(bad, token, fixtureTime); err == nil {
				t.Fatal("accepted invalid data")
			}
		})
	}
}
