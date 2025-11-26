package main

import (
	"embed"
	"fmt"
	"io/fs"
	"net/http"
	"strings"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/linux"
)

//go:embed all:frontend/dist
var assets embed.FS

//go:embed build/appicon.png
var icon []byte

func main() {
	app := NewApp()

	handler := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		path := r.URL.Path
		if path != "/" && strings.HasSuffix(path, "/") {
			path = strings.TrimSuffix(path, "/")
		}

		if app.isLoading && (path == "/" || path == "/index.html") {
			loadingContent, err := fs.ReadFile(assets, "frontend/dist/loading.html")
			if err != nil {
				fmt.Printf("Error reading loading.html: %v\n", err)
				w.WriteHeader(http.StatusInternalServerError)
				w.Write([]byte("Error loading application"))
			} else {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
				w.WriteHeader(http.StatusOK)
				w.Write(loadingContent)
			}
			return
		}

		if path == "/" || path == "" {
			indexContent, err := fs.ReadFile(assets, "frontend/dist/index.html")
			if err != nil {
				fmt.Printf("Error reading index.html: %v\n", err)
				w.WriteHeader(http.StatusNotFound)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
			w.WriteHeader(http.StatusOK)
			w.Write(indexContent)
			return
		}

		// фикс редиректов
		wrappedWriter := &responseWriterWrapper{
			ResponseWriter: w,
			statusCode:     http.StatusOK,
		}

		fsHandler := http.FileServer(http.FS(mustSubFS(assets, "frontend/dist")))
		fsHandler.ServeHTTP(wrappedWriter, r)

		if wrappedWriter.statusCode == http.StatusMovedPermanently ||
			wrappedWriter.statusCode == http.StatusFound {
			fmt.Printf("Intercepted redirect, serving file directly\n")

			cleanPath := strings.TrimPrefix(path, "/")
			content, err := assets.ReadFile("frontend/dist/" + cleanPath)
			if err != nil {
				fmt.Printf("Error reading file after redirect: %v\n", err)
				w.WriteHeader(http.StatusNotFound)
				return
			}

			w.WriteHeader(http.StatusOK)
			w.Write(content)
		}
	})

	err := wails.Run(&options.App{
		Title: "Upupa Epops",
		AssetServer: &assetserver.Options{
			Handler: handler,
		},
		BackgroundColour: &options.RGBA{R: 27, G: 38, B: 54, A: 1},
		OnStartup:        app.startup,
		OnShutdown:       app.shutdown,
		StartHidden:      true,
		Frameless:        false,
		Linux: &linux.Options{
			Icon:                icon,
			WindowIsTranslucent: false,
			WebviewGpuPolicy:    linux.WebviewGpuPolicyAlways,
			ProgramName:         "Upupa Epops",
		},
		Bind: []interface{}{
			app,
		},
	})

	if err != nil {
		println("Error:", err.Error())
	}
}

func mustSubFS(fsys fs.FS, dir string) fs.FS {
	subFS, err := fs.Sub(fsys, dir)
	if err != nil {
		panic(err)
	}
	return subFS
}

// responseWriterWrapper для отслеживания статус кодов
type responseWriterWrapper struct {
	http.ResponseWriter
	statusCode int
}

func (w *responseWriterWrapper) WriteHeader(statusCode int) {
	w.statusCode = statusCode
	if statusCode != http.StatusMovedPermanently &&
		statusCode != http.StatusFound {
		w.ResponseWriter.WriteHeader(statusCode)
	}
}
