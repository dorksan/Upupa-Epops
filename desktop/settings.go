package main

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
)

type Configuration struct {
	ChooseBackend  bool `json:"chooseBackend"`
	MaxRetires     int  `json:"maxRetries"`
	RetryInterval  int  `json:"retryInterval"`
	TimeToShutdown int  `json:"timeToShutdown"`
}

const configFileName = "config.json"

func (a *App) initConfig() error {
	exePath, err := os.Executable()
	if err != nil {
		a.logPrintf("Failed to get executable path: %v", err)
		return err
	}
	exeDir := filepath.Dir(exePath)
	configPath := filepath.Join(exeDir, configFileName)
	if _, err := os.Stat(configPath); os.IsNotExist(err) {
		a.logPrintf("Configuration file not found, creating new one")
		file, err := os.Create(configPath)
		check(err)
		defer file.Close()

		config := &Configuration{
			ChooseBackend:  false,
			MaxRetires:     10,
			RetryInterval:  2,
			TimeToShutdown: 15,
		}

		serialized, err := json.MarshalIndent(config, "", "  ")
		check(err)

		fmt.Println(file, string(serialized))
		_, err = file.Write(serialized)
		check(err)
	}

	a.logPrintf("Loading config from file: %s", configPath)
	file, err := os.Open(configPath)
	check(err)
	defer file.Close()

	fileStat, err := file.Stat()
	var serializedData = make([]byte, fileStat.Size())
	_, err = file.Read(serializedData)
	check(err)

	err = json.Unmarshal(serializedData, &a.config)
	check(err)
	return nil
}
