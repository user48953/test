// Last Z Simulator for the desktop: one program that needs no installing. It
// shows the app in a window of its own (window_windows.go; in the browser
// where that can't open), serves it from this computer only, and keeps
// everything the player saves in a data file next to the program
// (LastZSimulator-data.json), not in a browser or a claude.ai account. It also
// downloads the community sites' pages for the app's update check, which a
// page can't do itself.
//
// Build it with `npm run build-exe` (scripts/build-exe.mjs): that copies the app
// into desktop/web and builds dist/LastZSimulator.exe for 32-bit Windows (x86),
// which also runs on 64-bit Windows.
package main

import (
	"bufio"
	"context"
	"embed"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
)

//go:embed web
var webFiles embed.FS

//go:embed shim.js
var shim []byte

var version = "dev" // set by the build

const (
	appName    = "Last Z Simulator"
	appID      = "last-z-simulator"
	dataName   = "LastZSimulator-data.json"
	backupName = "LastZSimulator-data.backup.json"
	updateDir  = "LastZSimulator-updates"
	firstPort  = 47811 // a fixed address, so a bookmark keeps working
	lastPort   = 47820
)

func main() {
	browser := flag.Bool("browser", false, "use the app in the web browser instead of its own window")
	noBrowser := flag.Bool("no-browser", false, "don't open the app anywhere, just serve it (for testing)")
	dataFlag := flag.String("data", "", "the data file to use (default: "+dataName+" next to the program)")
	flag.Parse()

	// The app's own window where Windows has WebView2; otherwise the browser,
	// with this program's messages in a console window.
	logw := &libraryLog{}
	var whyNot error
	if windowSupported && !*browser && !*noBrowser {
		whyNot = prepareWindow()
	}
	windowed := windowSupported && !*browser && !*noBrowser && whyNot == nil
	if windowed {
		log.SetOutput(logw)
	} else {
		startConsole()
	}

	path, notes, err := dataPath(*dataFlag)
	if err != nil {
		fatal(err)
	}
	web, err := fs.Sub(webFiles, "web")
	if err != nil {
		fatal(err)
	}

	ln, port, running, err := listen(path)
	if err != nil {
		fatal(err)
	}
	if running != "" {
		// Already running with this data file: that copy comes to the front.
		allowForeground()
		if err := askToShow(running); err != nil && !*noBrowser {
			openBrowser(running)
		}
		if console {
			fmt.Printf("Last Z Simulator is already running (%s), with this data file: it should come to the front now.\n", running)
			time.Sleep(4 * time.Second)
		}
		return
	}

	st, storeNotes, err := openStore(path)
	if err != nil {
		fatal(err)
	}
	notes = append(notes, storeNotes...)
	for _, n := range notes {
		if strings.Contains(n, "couldn't be read") || strings.Contains(n, "temporary folder") {
			startNotice = strings.TrimSpace(startNotice + " " + n)
		}
	}
	srv := newServer(st, port, web, shim, filepath.Join(filepath.Dir(path), updateDir))
	if at := srv.updatedAt(); at != "" {
		notes = append(notes, fmt.Sprintf("Game data from an update check is in use (from %s). The app's update check can go back to the data this version came with.", at[:10]))
	}
	url := fmt.Sprintf("http://127.0.0.1:%d/", port)
	httpServer := &http.Server{Handler: srv, ReadHeaderTimeout: 10 * time.Second}
	done := make(chan error, 1)
	go func() { done <- httpServer.Serve(ln) }()
	stopServer := func() {
		// Let a save in progress finish.
		ctx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		httpServer.Shutdown(ctx)
	}

	if windowed {
		srv.windowed.Store(true)
		go func() {
			if err := <-done; err != nil && !errors.Is(err, http.ErrServerClosed) {
				fatal(fmt.Errorf("the app stopped: %w", err))
			}
		}()
		if whyNot = runWindow(url, srv, logw); whyNot == nil {
			stopServer() // the window was closed
			return
		}
		// The window couldn't open: carry on in the browser.
		srv.windowed.Store(false)
		startConsole()
	}

	fmt.Printf("Running at %s\n", url)
	switch {
	case errors.Is(whyNot, errNoWebView2):
		fmt.Printf("\nLast Z Simulator opens in a window of its own with Microsoft Edge WebView2, which isn't on this\ncomputer. It comes with Windows 11 and up-to-date Windows 10, or install it (free, from Microsoft):\n  %s\nUntil then, the app opens in your browser.\n\n", webview2Link)
	case whyNot != nil:
		fmt.Printf("\nThe app's own window couldn't open (%v), so it opens in your browser.\n\n", whyNot)
	}
	if *noBrowser {
		fmt.Println("Open that address in your browser (Edge, Chrome or Firefox).")
	} else if err := openBrowser(url); err != nil {
		fmt.Println("Open that address in your browser (Edge, Chrome or Firefox).")
	} else {
		fmt.Println("It should open in your browser now. If it doesn't, open that address in Edge, Chrome or Firefox.")
	}
	fmt.Printf("\nYour data is saved to:\n  %s\n", path)
	for _, n := range notes {
		fmt.Printf("%s\n", n)
	}
	fmt.Println("\nKeep this window open while you use the app; close it to quit.")

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, os.Interrupt, syscall.SIGTERM)
	select {
	case err := <-done:
		fatal(fmt.Errorf("the app stopped: %w", err))
	case <-stop:
		stopServer()
	}
}

// console is true once this program's messages go to a console window.
var console bool

func startConsole() {
	if console {
		return
	}
	useConsole()
	console = true
	fmt.Printf("%s %s\n\n", appName, version)
}

// askToShow asks the copy of the program running at addr to bring the app to the front.
func askToShow(addr string) error {
	req, err := http.NewRequest(http.MethodPost, addr+"__show", nil)
	if err != nil {
		return err
	}
	req.Header.Set("X-LastZ", "1")
	client := http.Client{Timeout: 3 * time.Second}
	res, err := client.Do(req)
	if err != nil {
		return err
	}
	res.Body.Close()
	if res.StatusCode != http.StatusNoContent {
		return fmt.Errorf("it answered %s", res.Status)
	}
	return nil
}

// dataPath picks the data file: next to the program if it can write there,
// else in the user's settings folder.
func dataPath(flagPath string) (string, []string, error) {
	if flagPath != "" {
		abs, err := filepath.Abs(flagPath)
		return abs, nil, err
	}
	exe, err := os.Executable()
	if err == nil {
		exe, err = filepath.EvalSymlinks(exe)
	}
	if err != nil {
		return "", nil, fmt.Errorf("couldn't find where the program is: %w", err)
	}
	dir := filepath.Dir(exe)
	var notes []string
	if tmp, err := filepath.EvalSymlinks(os.TempDir()); err == nil && within(dir, tmp) {
		notes = append(notes, "Warning: the program is running from a temporary folder (perhaps straight from a .zip file), which Windows may empty. Move LastZSimulator.exe to a folder of its own, with its data file, and start it from there.")
	}
	if writable(dir) {
		return filepath.Join(dir, dataName), notes, nil
	}
	conf, err := os.UserConfigDir()
	if err != nil {
		return "", nil, fmt.Errorf("can't save next to the program (%s) and found no settings folder: %w", dir, err)
	}
	dir2 := filepath.Join(conf, appName)
	if err := os.MkdirAll(dir2, 0o700); err != nil {
		return "", nil, err
	}
	notes = append(notes, fmt.Sprintf("The program's folder (%s) can't be written to, so the data file is in your settings folder instead.", dir))
	return filepath.Join(dir2, dataName), notes, nil
}

func within(dir, parent string) bool {
	rel, err := filepath.Rel(parent, dir)
	return err == nil && rel != ".." && !strings.HasPrefix(rel, ".."+string(filepath.Separator))
}

func writable(dir string) bool {
	f, err := os.CreateTemp(dir, ".lastz-check-*")
	if err != nil {
		return false
	}
	name := f.Name()
	f.Close()
	os.Remove(name)
	return true
}

// listen takes the first free port from firstPort. If Last Z Simulator is
// already running on one with the same data file, it returns that address.
func listen(path string) (net.Listener, int, string, error) {
	for port := firstPort; port <= lastPort; port++ {
		ln, err := net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", port))
		if err == nil {
			return ln, port, "", nil
		}
		if ping(port, path) {
			return nil, 0, fmt.Sprintf("http://127.0.0.1:%d/", port), nil
		}
	}
	return nil, 0, "", fmt.Errorf("ports %d to %d are all in use", firstPort, lastPort)
}

func ping(port int, path string) bool {
	client := http.Client{Timeout: 2 * time.Second}
	res, err := client.Get(fmt.Sprintf("http://127.0.0.1:%d/__ping", port))
	if err != nil {
		return false
	}
	defer res.Body.Close()
	var p struct{ App, Data string }
	if json.NewDecoder(res.Body).Decode(&p) != nil || p.App != appID {
		return false
	}
	if runtime.GOOS == "windows" {
		return strings.EqualFold(filepath.Clean(p.Data), filepath.Clean(path))
	}
	return filepath.Clean(p.Data) == filepath.Clean(path)
}

func logf(format string, args ...any) {
	fmt.Printf("\n"+time.Now().Format("15:04")+" "+format+"\n", args...)
}

// fatal says what went wrong and ends the program: in a message box when the
// app has its own window, else in the console, waiting for Enter so the
// console doesn't close before it can be read.
func fatal(err error) {
	if errors.Is(err, os.ErrPermission) {
		err = fmt.Errorf("%w (another program may be using the file, or the folder is read-only)", err)
	}
	if !console {
		messageBox(fmt.Sprintf("Last Z Simulator can't start: %v", err), true)
		os.Exit(1)
	}
	fmt.Printf("\nLast Z Simulator can't start: %v\n\nPress Enter to close this window.\n", err)
	bufio.NewReader(os.Stdin).ReadString('\n')
	os.Exit(1)
}
