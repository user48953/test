//go:build windows

package main

// The app's own window on Windows: Microsoft Edge WebView2 (part of Windows 11
// and of up-to-date Windows 10) shows the app, served by this program, in a
// window of its own, without a browser's tabs and address bar.

import (
	"bytes"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unsafe"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

// The window and its message loop must stay on the program's first thread.
func init() { runtime.LockOSThread() }

const (
	iconID       = 1 // set by cmd/mkres
	webview2Link = "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
)

var (
	user32   = windows.NewLazySystemDLL("user32.dll")
	kernel32 = windows.NewLazySystemDLL("kernel32.dll")

	errNoWebView2 = errors.New("Microsoft Edge WebView2 isn't installed")
)

// cacheDir holds the window's browser cache (not the player's data, which is
// in the data file): %LOCALAPPDATA%\Last Z Simulator.
func cacheDir() string {
	dir, err := os.UserCacheDir()
	if err != nil {
		dir = os.TempDir()
	}
	return filepath.Join(dir, appName)
}

// prepareWindow checks that the window can open. Microsoft's WebView2Loader.dll
// (which comes with the WebView2 library, signed by Microsoft) is written to the
// cache folder and loaded from there.
func prepareWindow() error {
	dir := cacheDir()
	dll := filepath.Join(dir, "WebView2Loader.dll")
	if b, err := os.ReadFile(dll); err != nil || !bytes.Equal(b, webviewloader.WebView2Loader) {
		os.MkdirAll(dir, 0o700)
		os.WriteFile(dll, webviewloader.WebView2Loader, 0o600)
	}
	// Once loaded, the library finds it by name. If this fails, the library uses its own copy.
	windows.LoadLibrary(dll)
	v, err := webviewloader.GetInstalledVersion()
	if err != nil {
		return fmt.Errorf("couldn't check for Microsoft Edge WebView2: %w", err)
	}
	if v == "" {
		return errNoWebView2
	}
	return nil
}

// libraryLog keeps what the WebView2 library logs. It logs only when something
// fails, and some failures end the program right after: those are shown first.
type libraryLog struct {
	mu    sync.Mutex
	lines []string
}

func (l *libraryLog) Write(p []byte) (int, error) {
	line := strings.TrimSpace(string(p))
	l.mu.Lock()
	l.lines = append(l.lines, line)
	l.mu.Unlock()
	if strings.Contains(line, "failed") {
		messageBox("Last Z Simulator couldn't open its window ("+line+").\n\nStart it with the -browser option to use it in your browser instead, or reinstall Microsoft Edge WebView2 from "+webview2Link+".", true)
	}
	return len(p), nil
}

// runWindow shows the app at url in its own window until the window is closed.
// It returns an error, before showing anything, if the window can't open.
func runWindow(url string, srv *server, logw *libraryLog) error {
	width, height, minW, minH := windowSize()
	w := webview2.NewWithOptions(webview2.WebViewOptions{
		DataPath:  filepath.Join(cacheDir(), "WebView2"),
		AutoFocus: true,
		WindowOptions: webview2.WindowOptions{
			Title: appName, Width: uint(width), Height: uint(height), IconId: iconID, Center: true,
		},
	})
	if w == nil {
		closeStrayWindow()
		logw.mu.Lock()
		defer logw.mu.Unlock()
		return fmt.Errorf("the window couldn't open (%s)", strings.Join(logw.lines, "; "))
	}
	w.SetSize(minW, minH, webview2.HintMin)
	hwnd := uintptr(w.Window())
	srv.setShow(func() { w.Dispatch(func() { bringToFront(hwnd) }) })
	w.Navigate(url)
	w.Run()
	return nil
}

// windowSize is 1280×860 at 100% scaling, scaled to the screen's, and no more
// than 92% of the screen's work area; the smallest size is 720×500 scaled.
func windowSize() (w, h, minW, minH int) {
	dpi := 96
	if p := user32.NewProc("GetDpiForSystem"); p.Find() == nil {
		if r, _, _ := p.Call(); r != 0 {
			dpi = int(r)
		}
	}
	scale := func(n int) int { return n * dpi / 96 }
	w, h, minW, minH = scale(1280), scale(860), scale(720), scale(500)
	var area struct{ Left, Top, Right, Bottom int32 }
	const spiGetWorkArea = 0x30
	if r, _, _ := user32.NewProc("SystemParametersInfoW").Call(spiGetWorkArea, 0, uintptr(unsafe.Pointer(&area)), 0); r != 0 {
		aw, ah := int(area.Right-area.Left), int(area.Bottom-area.Top)
		w, h = min(w, aw*92/100), min(h, ah*92/100)
		minW, minH = min(minW, w), min(minH, h)
	}
	return w, h, minW, minH
}

// closeStrayWindow closes the empty window the library leaves when WebView2 fails.
func closeStrayWindow() {
	class, _ := windows.UTF16PtrFromString("webview")
	hwnd, _, _ := user32.NewProc("FindWindowW").Call(uintptr(unsafe.Pointer(class)), 0)
	if hwnd == 0 {
		return
	}
	var pid uint32
	user32.NewProc("GetWindowThreadProcessId").Call(hwnd, uintptr(unsafe.Pointer(&pid)))
	if int(pid) == os.Getpid() {
		user32.NewProc("DestroyWindow").Call(hwnd)
	}
}

// bringToFront shows the window, restored if minimized, in front of the others.
func bringToFront(hwnd uintptr) {
	const swRestore = 9
	if iconic, _, _ := user32.NewProc("IsIconic").Call(hwnd); iconic != 0 {
		user32.NewProc("ShowWindow").Call(hwnd, swRestore)
	}
	user32.NewProc("SetForegroundWindow").Call(hwnd)
}

// allowForeground lets the copy already running come to the front when this
// one (which the player just started) asks it to.
func allowForeground() {
	const asfwAny = ^uintptr(0)
	user32.NewProc("AllowSetForegroundWindow").Call(asfwAny)
}

// messageBox shows a message when there's no console to print it in.
func messageBox(text string, isError bool) {
	t, _ := windows.UTF16PtrFromString(text)
	c, _ := windows.UTF16PtrFromString(appName)
	flags := uintptr(0x40) // MB_ICONINFORMATION
	if isError {
		flags = 0x10 // MB_ICONERROR
	}
	user32.NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(t)), uintptr(unsafe.Pointer(c)), flags|0x10000) // MB_SETFOREGROUND
}

// useConsole opens a console window to print in (the program is built without
// one, for the app window): the one it was started from, or a new one.
func useConsole() {
	const attachParent = ^uintptr(0)
	if r, _, _ := kernel32.NewProc("AttachConsole").Call(attachParent); r == 0 {
		kernel32.NewProc("AllocConsole").Call()
	}
	if f, err := os.OpenFile("CONOUT$", os.O_WRONLY, 0); err == nil {
		os.Stdout, os.Stderr = f, f
	}
	if f, err := os.OpenFile("CONIN$", os.O_RDONLY, 0); err == nil {
		os.Stdin = f
	}
	setTitle(appName)
}

func setTitle(title string) {
	p, err := syscall.UTF16PtrFromString(title)
	if err != nil {
		return
	}
	kernel32.NewProc("SetConsoleTitleW").Call(uintptr(unsafe.Pointer(p)))
}

const windowSupported = true
