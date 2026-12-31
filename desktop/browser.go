package main

import (
	"os/exec"
	"runtime"
)

// openBrowser opens an address in the default browser (a variable, so tests
// don't open one).
var openBrowser = func(url string) error {
	switch runtime.GOOS {
	case "windows":
		return exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	case "darwin":
		return exec.Command("open", url).Start()
	default:
		return exec.Command("xdg-open", url).Start()
	}
}
