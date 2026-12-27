//go:build production

package main

import (
	"embed"
	"io/fs"
)

// The required paths make an absent or incomplete build a compile error.
//
//go:embed all:dist
//go:embed dist/index.html dist/games/index.html dist/play/index.html dist/profile/index.html
//go:embed dist/klondike/table/index.html dist/_next/static/chunks/*.js dist/fonts/Vazirmatn-Variable.woff2
//go:embed dist/audio dist/manifest.webmanifest dist/sw.js dist/precache-manifest.js
var assets embed.FS

func webFiles() (fs.FS, func(), error) {
	files, err := fs.Sub(assets, "dist")
	return files, func() {}, err
}
