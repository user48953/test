//go:build !windows

package main

// Outside Windows there's no app window: the program serves the app to the
// browser, with its messages in the terminal it was started from.

import "errors"

const windowSupported = false

type libraryLog struct{}

func (*libraryLog) Write(p []byte) (int, error) { return len(p), nil }

func prepareWindow() error { return errors.New("the app window needs Windows") }

func runWindow(string, *server, *libraryLog) error { return prepareWindow() }

func allowForeground() {}

func messageBox(string, bool) {}

func useConsole() {}

func setTitle(string) {}

var errNoWebView2 = errors.New("no app window outside Windows")

const webview2Link = ""
