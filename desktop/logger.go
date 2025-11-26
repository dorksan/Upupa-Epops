package main

import (
	"bytes"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"time"
)

// initLogger инициализация журнала
func (a *App) initLogger() error {

	exePath, err := os.Executable()
	if err != nil {
		return fmt.Errorf("failed to get executable path: %w", err)
	}
	exeDir := filepath.Dir(exePath)
	timestamp := time.Now().Format("2006-01-02_15-04-05")
	logFileName := fmt.Sprintf("app_%s.log", timestamp)
	logFilePath := filepath.Join(exeDir, "logs", logFileName)
	logsDir := filepath.Join(exeDir, "logs")
	err = os.MkdirAll(logsDir, 0755)
	check(err)
	logFile, err := os.OpenFile(logFilePath, os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	check(err)

	a.logFile = logFile

	multiWriter := io.MultiWriter(os.Stdout, logFile)

	a.logger = log.New(multiWriter, "[APP] ", log.LstdFlags|log.Lshortfile)

	a.logger.Printf("=== Application starting ===")
	a.logger.Printf("Log file: %s", logFilePath)
	a.logger.Printf("Executable directory: %s", exeDir)

	return nil
}

// logPrintf добавление форматированного сообщения в журнал
func (a *App) logPrintf(format string, v ...interface{}) {
	if a.logger != nil {
		a.logger.Printf(format, v...)
	} else {
		fmt.Printf(format+"\n", v...)
	}
}

// logPrintln добавление сообщения в лог
func (a *App) logPrintln(v ...interface{}) {
	if a.logger != nil {
		a.logger.Println(v...)
	} else {
		fmt.Println(v...)
	}
}

// prefixWriter добавляет префикс к каждой строке вывода
type prefixWriter struct {
	logger *log.Logger
	buffer bytes.Buffer
}

func (pw *prefixWriter) Write(p []byte) (n int, err error) {
	n = len(p)

	// Добавляем новые данные в буфер
	pw.buffer.Write(p)

	// Обрабатываем все полные строки
	for {
		line, err := pw.buffer.ReadBytes('\n')
		if err != nil {
			// Если нет полной строки, возвращаем данные обратно в буфер
			if err == io.EOF {
				pw.buffer.Write(line)
				break
			}
			return n, err
		}

		// Убираем \n в конце, так как logger.Println добавит свой
		lineStr := string(line)
		if len(lineStr) > 0 && lineStr[len(lineStr)-1] == '\n' {
			lineStr = lineStr[:len(lineStr)-1]
		}

		// Убираем также \r если есть (для Windows)
		if len(lineStr) > 0 && lineStr[len(lineStr)-1] == '\r' {
			lineStr = lineStr[:len(lineStr)-1]
		}

		// Записываем строку через logger (с timestamp)
		if len(lineStr) > 0 {
			pw.logger.Println(lineStr)
		}
	}

	return n, nil
}

// Flush записывает оставшиеся данные из буфера (если есть незавершенная строка)
func (pw *prefixWriter) Flush() error {
	if pw.buffer.Len() > 0 {
		lineStr := pw.buffer.String()
		// Убираем trailing whitespace
		if len(lineStr) > 0 && (lineStr[len(lineStr)-1] == '\n' || lineStr[len(lineStr)-1] == '\r') {
			lineStr = lineStr[:len(lineStr)-1]
		}
		if len(lineStr) > 0 {
			pw.logger.Println(lineStr)
		}
		pw.buffer.Reset()
	}
	return nil
}

// newPrefixWriter создает новый prefixWriter с отдельным логгером
func newPrefixWriter(writer io.Writer, prefix string) *prefixWriter {
	return &prefixWriter{
		logger: log.New(writer, prefix, log.LstdFlags),
	}
}
