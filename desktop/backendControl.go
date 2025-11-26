package main

import (
	"encoding/json"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"time"

	"github.com/wailsapp/wails/v2/pkg/runtime"
)

// startBackend запуск процесса Python
func (a *App) startBackend() {
	exePath, err := os.Executable()
	if err != nil {
		a.logPrintf("Failed to get executable path: %v", err)
		return
	}
	exeDir := filepath.Dir(exePath)

	a.logPrintf("Executable directory: %s", exeDir)

	pythonExe := filepath.Join(exeDir, "python", "bin", "python3.8")

	var absPath string
	if _, err := os.Stat(pythonExe); err == nil {
		absPath, _ = filepath.Abs(pythonExe)
		a.logPrintf("Python executable found: %s", absPath)
	} else {
		a.logPrintf("Python executable not found: %s", pythonExe)
		return
	}

	backendScript := filepath.Join(exeDir, "back", "main.py")

	if _, err := os.Stat(backendScript); os.IsNotExist(err) {
		a.logPrintf("Backend script not found: %s", backendScript)
		return
	}

	a.logPrintf("Backend script found: %s", backendScript)

	a.backendCmd = exec.Command(absPath, "-u", backendScript)
	a.backendCmd.Dir = exeDir

	if a.logFile != nil {
		backendWriter := newPrefixWriter(
			io.MultiWriter(os.Stdout, a.logFile),
			"[BACKEND] ",
		)
		a.backendCmd.Stdout = backendWriter
		a.backendCmd.Stderr = backendWriter
	} else {
		a.backendCmd.Stdout = os.Stdout
		a.backendCmd.Stderr = os.Stderr
	}

	a.logPrintln("Starting backend...")
	a.logPrintf("Working directory: %s", a.backendCmd.Dir)
	a.logPrintf("Backend command: %s", a.backendCmd.String())

	if err := a.backendCmd.Start(); err != nil {
		a.logPrintf("Failed to start backend: %v", err)
		return
	}

	a.logPrintf("Backend started with PID: %d", a.backendCmd.Process.Pid)

	go a.waitForSwagger()
}

// stopBackend остановка процесса Python
func (a *App) stopBackend() {
	if a.backendCmd != nil && a.backendCmd.Process != nil {
		a.logPrintf("Stopping backend with PID: %d", a.backendCmd.Process.Pid)
		err := a.backendCmd.Process.Kill()
		a.checkWithLogPrintf(err, "Error killing backend process: %v")
		a.logPrintln("Backend process stopped successfully")
		a.backendCmd.Wait()
	}
}

// waitForSwagger опрос бэкенда для мониторинга состояния Swagger
func (a *App) waitForSwagger() {
	healthURL := "http://localhost:8000/health"

	retryInterval := time.Duration(a.config.RetryInterval) * time.Second

	a.logPrintln("Waiting for backend to be ready...")

	for i := 0; i < a.config.MaxRetires; i++ {
		resp, err := http.Get(healthURL)
		if err == nil && resp.StatusCode == 200 {
			body, err := io.ReadAll(resp.Body)
			resp.Body.Close()

			if err != nil {
				a.logPrintf("Error reading response body: %v", err)
				continue
			}
			a.logPrintf("Backend health check response: %s", string(body))
			var data map[string]interface{}
			if err := json.Unmarshal(body, &data); err == nil {
				if status, ok := data["status"]; ok && status == "healthy" {
					a.logPrintln("Backend is ready! Endpoint available.")
					if status, ok := data["model_loaded"]; ok && status == true {
						a.logPrintln("Model is loaded!.")
						a.isLoading = false
						runtime.WindowReload(a.ctx)
						a.logPrintln("Window reloaded with main interface")
						a.backendReady <- true
						return
					}
				}
			}
			continue
		}

		if resp != nil {
			resp.Body.Close()
		}

		a.logPrintf("Backend not ready yet (attempt %d/%d)...", i+1, a.config.MaxRetires)
		time.Sleep(retryInterval)
	}

	a.logPrintln("Warning: Backend did not become available within the timeout period")

	a.hasTimeout = true

	runtime.WindowReload(a.ctx)
	runtime.EventsEmit(a.ctx, "backend-timeout")

	a.logPrintf("Initiate shutdown")

	a.startShutdownTimer()

	a.backendReady <- false
}
