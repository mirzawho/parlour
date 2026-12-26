package users

import (
	"context"
	"errors"
	"math"
	"path/filepath"
	"reflect"
	"testing"
)

func TestRepository(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "private", "a?#.sqlite")
	repo, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	user := User{ID: math.MaxInt64, Fullname: "O'Neil فارسی"}
	if err := repo.Create(ctx, user); err != nil {
		t.Fatal(err)
	}
	if err := repo.Create(ctx, user); !errors.Is(err, ErrConflict) {
		t.Fatalf("duplicate: %v", err)
	}
	if err := repo.Close(); err != nil {
		t.Fatal(err)
	}
	repo, err = Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer repo.Close()
	check := func() {
		t.Helper()
		got, err := repo.GetByID(ctx, user.ID)
		if err != nil || !reflect.DeepEqual(got, user) {
			t.Fatalf("got %+v, %v, want %+v", got, err, user)
		}
	}
	check()
	photo := "photo"
	user.Avatar = &photo
	if err := repo.Update(ctx, user); err != nil {
		t.Fatal(err)
	}
	check()
	user.Fullname = "New name"
	user.Avatar = nil
	for range 2 {
		if err := repo.Upsert(ctx, user); err != nil {
			t.Fatal(err)
		}
	}
	check()
	user.ID = math.MinInt64
	if err := repo.Upsert(ctx, user); err != nil {
		t.Fatal(err)
	}
	check()
	var count int
	if err := repo.db.QueryRowContext(ctx, "SELECT count(*) FROM users").Scan(&count); err != nil || count != 2 {
		t.Fatalf("count: %d, %v", count, err)
	}
	if err := repo.Delete(ctx, user.ID); err != nil {
		t.Fatal(err)
	}
	_, err = repo.GetByID(ctx, user.ID)
	for _, failure := range []error{err, repo.Update(ctx, user), repo.Delete(ctx, user.ID)} {
		if !errors.Is(failure, ErrNotFound) {
			t.Fatalf("missing user: %v", failure)
		}
	}
	canceled, cancel := context.WithCancel(ctx)
	cancel()
	if err := repo.Upsert(canceled, user); !errors.Is(err, context.Canceled) {
		t.Fatalf("canceled: %v", err)
	}
}

func TestMigrationAndConnections(t *testing.T) {
	ctx := t.Context()
	path := filepath.Join(t.TempDir(), "users.db")
	repo, err := Open(ctx, path)
	if err != nil {
		t.Fatal(err)
	}
	defer repo.Close()
	// Force a new physical connection after the migration.
	repo.db.SetMaxIdleConns(0)
	for pragma, want := range map[string]string{"user_version": "1", "journal_mode": "wal", "foreign_keys": "1", "busy_timeout": "5000"} {
		var got string
		if err := repo.db.QueryRowContext(ctx, "PRAGMA "+pragma).Scan(&got); err != nil || got != want {
			t.Fatalf("%s: %q, %v", pragma, got, err)
		}
	}
	if _, err := repo.db.ExecContext(ctx, "PRAGMA user_version = 2"); err != nil {
		t.Fatal(err)
	}
	if other, err := Open(ctx, path); err == nil {
		other.Close()
		t.Fatal("accepted a newer schema")
	}
}
