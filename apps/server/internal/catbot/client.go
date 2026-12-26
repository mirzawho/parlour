// Package catbot implements an opt-in Bot API compatibility client.
package catbot

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"time"
)

const maxReply = 1 << 20

var (
	validToken = regexp.MustCompile(`^[A-Za-z0-9:_-]+$`)
	errRequest = errors.New("Cat bot request failed")
	errReply   = errors.New("invalid Cat bot response")
)

type Client struct {
	http  *http.Client
	base  string
	token string
	app   string
}

func (*Client) String() string { return "Cat bot client" }

func New(base, token, app string) (*Client, error) {
	origin, err := url.Parse(base)
	if err != nil || !allowedURL(origin) || (origin.Path != "" && origin.Path != "/") || origin.RawQuery != "" || origin.ForceQuery || strings.ContainsAny(base, "?#") {
		return nil, errors.New("invalid BOT_API_BASE_URL")
	}
	if !validToken.MatchString(token) {
		return nil, errors.New("invalid BOT_TOKEN")
	}
	target, err := url.Parse(app)
	if err != nil || !allowedURL(target) || strings.Contains(app, token) || strings.Contains(target.Path, token) {
		return nil, errors.New("invalid MINI_APP_URL")
	}
	return &Client{
		base:  strings.TrimSuffix(origin.String(), "/"),
		token: token,
		app:   app,
		http: &http.Client{
			Timeout: 35 * time.Second,
			CheckRedirect: func(*http.Request, []*http.Request) error {
				return http.ErrUseLastResponse
			},
		},
	}, nil
}

func allowedURL(u *url.URL) bool {
	host := strings.TrimRight(strings.ToLower(u.Hostname()), ".")
	return u.Scheme == "https" && host != "" && u.User == nil && host != "telegram.org" && !strings.HasSuffix(host, ".telegram.org")
}

// A transport error can contain the complete token-bearing URL. Never return it
// or the server's diagnostic body to the caller.
func (c *Client) call(ctx context.Context, method string, args, result any) error {
	data, err := json.Marshal(args)
	if err != nil {
		return errRequest
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.base+"/bot"+c.token+"/"+method, bytes.NewReader(data))
	if err != nil {
		return errRequest
	}
	req.Header.Set("Content-Type", "application/json")
	resp, err := c.http.Do(req)
	if err != nil {
		return errRequest
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return errRequest
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxReply+1))
	if err != nil || len(body) > maxReply {
		return errReply
	}
	var reply struct {
		OK     bool            `json:"ok"`
		Result json.RawMessage `json:"result"`
	}
	if json.Unmarshal(body, &reply) != nil || !reply.OK || json.Unmarshal(reply.Result, result) != nil {
		return errReply
	}
	return nil
}
