package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/exec"
	"sync"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	ctx          context.Context
	backendCmd   *exec.Cmd
	backendReady chan bool
	isLoading    bool
	hasTimeout   bool
	logFile      *os.File
	logger       *log.Logger
	config       Configuration
	mu           sync.RWMutex
}

func NewApp() *App {
	return &App{
		backendReady: make(chan bool, 1),
		isLoading:    true,
	}
}

// GetLoadingStatus получение статуса загрузки
func (a *App) GetLoadingStatus() map[string]interface{} {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return map[string]interface{}{
		"loading": a.isLoading,
		"ready":   !a.isLoading,
		"timeout": a.hasTimeout,
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx

	if err := a.initLogger(); err != nil {
		fmt.Printf("Failed to initialize logger: %v\n", err)
	}

	err := a.initConfig()

	a.checkWithLogPrintf(err, "Error initializing config: %v")

	a.logPrintln("Application startup initiated")

	go func() {
		time.Sleep(500 * time.Millisecond)

		runtime.WindowShow(a.ctx)
		a.logPrintln("Loading window shown")

		runtime.WindowMaximise(a.ctx)
		a.logPrintln("Window maximized")
	}()

	if !a.config.ChooseBackend {
		go a.startBackend()
	} else {
		a.isLoading = false
	}
}

func (a *App) shutdown(ctx context.Context) {
	a.logPrintln("=== Shutting down application ===")
	if a.config.ChooseBackend {
		a.stopBackend()
	}

	if a.logFile != nil {
		a.logPrintln("Closing log file")
		a.logFile.Close()
	}

}

func (a *App) startShutdownTimer() {
	remainingTime := a.config.TimeToShutdown
	ticker := time.NewTicker(1 * time.Second)

	go func() {
		defer ticker.Stop()

		for range ticker.C {
			remainingTime--
			runtime.EventsEmit(a.ctx, "timer:update", remainingTime)
			fmt.Println(remainingTime)
			if remainingTime <= 0 {
				ticker.Stop()
				runtime.Quit(a.ctx)
				break
			}
		}
	}()
}

func (a *App) GetChooseBackend() bool {
	return a.config.ChooseBackend
}
