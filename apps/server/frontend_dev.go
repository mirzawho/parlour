//go:build !production

package main

import (
	"io/fs"
	"os"
)

// A plain Go build can run the HTTP service without a frontend build.
func webFiles() (fs.FS, func(), error) {
	dir := os.Getenv("WEB_ROOT")
	if dir == "" {
		return nil, func() {}, nil
	}
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, nil, err
	}
	return root.FS(), func() { root.Close() }, nil
}
