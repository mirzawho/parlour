package users

import (
	"context"
	"database/sql"
	"errors"
)

var (
	ErrNotFound = errors.New("user not found")
	ErrConflict = errors.New("user already exists")
)

type User struct {
	ID       int64
	Fullname string
	Avatar   *string
}

type Repository struct {
	db *sql.DB
}

func (r *Repository) Close() error { return r.db.Close() }

func (r *Repository) Create(ctx context.Context, u User) error {
	result, err := r.db.ExecContext(ctx, `
    INSERT INTO users (user_id, fullname, avatar) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO NOTHING`, u.ID, u.Fullname, u.Avatar)
	return affected(result, err, ErrConflict)
}

func (r *Repository) GetByID(ctx context.Context, id int64) (User, error) {
	var u User
	err := r.db.QueryRowContext(ctx, "SELECT user_id, fullname, avatar FROM users WHERE user_id = ?", id).Scan(&u.ID, &u.Fullname, &u.Avatar)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, ErrNotFound
	}
	return u, err
}

func (r *Repository) Update(ctx context.Context, u User) error {
	result, err := r.db.ExecContext(ctx, "UPDATE users SET fullname = ?, avatar = ? WHERE user_id = ?", u.Fullname, u.Avatar, u.ID)
	return affected(result, err, ErrNotFound)
}

func (r *Repository) Delete(ctx context.Context, id int64) error {
	result, err := r.db.ExecContext(ctx, "DELETE FROM users WHERE user_id = ?", id)
	return affected(result, err, ErrNotFound)
}

func (r *Repository) Upsert(ctx context.Context, u User) error {
	_, err := r.db.ExecContext(ctx, `
    INSERT INTO users (user_id, fullname, avatar) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET fullname = excluded.fullname, avatar = excluded.avatar`, u.ID, u.Fullname, u.Avatar)
	return err
}

// SyncAccount preserves a prior photo when this launch has no authoritative photo field.
func (r *Repository) SyncAccount(ctx context.Context, u User, photoPresent bool) (User, error) {
	err := r.db.QueryRowContext(ctx, `
    INSERT INTO users (user_id, fullname, avatar) VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET fullname = excluded.fullname,
        avatar = CASE WHEN ? THEN excluded.avatar ELSE users.avatar END
    RETURNING avatar`, u.ID, u.Fullname, u.Avatar, photoPresent).Scan(&u.Avatar)
	return u, err
}

func affected(result sql.Result, err, empty error) error {
	if err != nil {
		return err
	}
	n, err := result.RowsAffected()
	if err == nil && n == 0 {
		return empty
	}
	return err
}
