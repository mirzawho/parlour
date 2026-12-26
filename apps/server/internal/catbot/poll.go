package catbot

import (
	"context"
	"log/slog"
	"math"
	"time"
)

type update struct {
	ID      int64 `json:"update_id"`
	Message *struct {
		Text string `json:"text"`
		Chat struct {
			ID   int64  `json:"id"`
			Type string `json:"type"`
		} `json:"chat"`
	} `json:"message"`
}

// Run owns a single polling loop. Unacknowledged sends are retried on the
// next poll, so a lost acknowledgement can repeat a welcome message.
func (c *Client) Run(ctx context.Context) {
	var offset int64
	delay := time.Second
	for ctx.Err() == nil {
		if err := c.poll(ctx, &offset); err == nil {
			delay = time.Second
			continue
		}
		if ctx.Err() != nil {
			return
		}
		slog.Warn("Cat bot request failed, retrying", "delay", delay)
		select {
		case <-ctx.Done():
			return
		case <-time.After(delay):
			delay = min(2*delay, 30*time.Second)
		}
	}
}

func (c *Client) poll(ctx context.Context, offset *int64) error {
	var updates []update
	args := map[string]any{"offset": *offset, "timeout": 25, "allowed_updates": []string{"message"}}
	if err := c.call(ctx, "getUpdates", args, &updates); err != nil {
		return err
	}
	if updates == nil {
		return errReply
	}
	for _, u := range updates {
		if u.ID <= 0 || u.ID == math.MaxInt64 {
			return errReply
		}
		if u.ID < *offset {
			continue
		}
		msg := u.Message
		if msg != nil && msg.Text == "/start" && msg.Chat.Type == "private" {
			if msg.Chat.ID == 0 {
				return errReply
			}
			if err := c.welcome(ctx, msg.Chat.ID); err != nil {
				return err
			}
		}
		*offset = u.ID + 1
	}
	return nil
}

func (c *Client) welcome(ctx context.Context, chatID int64) error {
	button := map[string]any{"text": "شروع بازی", "web_app": map[string]string{"url": c.app}}
	payload := map[string]any{
		"chat_id":      chatID,
		"text":         "به پارلور خوش آمدید!",
		"reply_markup": map[string]any{"inline_keyboard": [][]map[string]any{{button}}},
	}
	var sent struct {
		ID int64 `json:"message_id"`
	}
	if err := c.call(ctx, "sendMessage", payload, &sent); err != nil {
		return err
	}
	if sent.ID <= 0 {
		return errReply
	}
	return nil
}
