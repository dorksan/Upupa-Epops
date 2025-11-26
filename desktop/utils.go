package main

func check(e error) {
	if e != nil {
		panic(e)
	}
}

func (a *App) checkWithLogPrintf(e error, format string) {
	if e != nil {
		a.logger.Printf(format, e)
		panic(e)
	}
}
