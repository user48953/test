package main

// The local web server: the app's files, the data file's contents for the page,
// saving changes, downloads for the update check, and game data from an update
// check. Only this computer can reach it (it listens on 127.0.0.1), and only
// pages it served itself can save or download: requests must name this server
// as their host (so other sites can't reach it by DNS tricks) and carry a
// header other sites' pages can't send without asking first.

import (
	"bytes"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

const userAgent = "Mozilla/5.0 (X11; Linux x86_64) last-z-simulator data build"

// The community sites the update check reads, as listed in src/sources/fetch.js
// (a test checks the two lists match).
var sourceHosts = []string{"lastz.fandom.com", "ztools.co.uk", "wild-hoggs.com", "gamides.com", "lastz.gg"}

// Game data files an update check may replace.
var updatable = []string{"src/research-data.js", "src/tank-data.js", "src/hero-data.js"}

const (
	maxDownload   = 30 * 1024 * 1024
	maxUpdateFile = 15 * 1024 * 1024
)

type server struct {
	store    *store
	port     int
	web      fs.FS
	shim     []byte
	updates  string      // folder for game data from an update check
	windowed atomic.Bool // shown in the app's own window, not a browser
	client   *http.Client
	mu       sync.Mutex // guards the updates folder
	showMu   sync.Mutex
	show     func() // brings the app's window to the front
}

func newServer(st *store, port int, web fs.FS, shim []byte, updates string) *server {
	s := &server{store: st, port: port, web: web, shim: shim, updates: updates}
	s.client = &http.Client{
		Timeout: 60 * time.Second,
		CheckRedirect: func(req *http.Request, via []*http.Request) error {
			if len(via) >= 5 {
				return errors.New("too many redirects")
			}
			if !sourceURL(req.URL) {
				return fmt.Errorf("redirected away from the community sites, to %s", req.URL.Host)
			}
			return nil
		},
	}
	return s
}

func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if !s.ownHost(r.Host) {
		http.Error(w, "Last Z Simulator only answers at its own address.", http.StatusMisdirectedRequest)
		return
	}
	h := w.Header()
	h.Set("Cache-Control", "no-store")
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("X-Frame-Options", "DENY")
	h.Set("Content-Security-Policy", "frame-ancestors 'none'")
	h.Set("Referrer-Policy", "no-referrer")
	switch r.URL.Path {
	case "/__ping":
		s.writeJSON(w, http.StatusOK, map[string]string{"app": appID, "version": version, "data": s.store.path})
	case "/__data":
		s.saveData(w, r)
	case "/__fetch":
		s.download(w, r)
	case "/__update":
		s.update(w, r)
	case "/__show":
		s.showApp(w, r)
	case "/__open":
		s.openLink(w, r)
	case "/__desktop.js":
		s.serveBytes(w, r, "desktop.js", s.shim)
	case "/", "/index.html":
		s.page(w, r)
	default:
		s.static(w, r)
	}
}

func (s *server) ownHost(host string) bool {
	p := strconv.Itoa(s.port)
	return host == "127.0.0.1:"+p || host == "localhost:"+p
}

// fromPage reports whether a request came from a page this server served: it
// carries the X-LastZ header (which other sites' pages can't add without this
// server's permission, never given) and, if it names an origin, it's this one.
func (s *server) fromPage(r *http.Request) bool {
	if r.Header.Get("X-LastZ") != "1" {
		return false
	}
	o := r.Header.Get("Origin")
	return o == "" || o == "http://"+r.Host
}

// ---------- the app's files ----------

var contentTypes = map[string]string{
	".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".png": "image/png",
	".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2",
	".txt": "text/plain; charset=utf-8",
}

func (s *server) serveBytes(w http.ResponseWriter, r *http.Request, name string, b []byte) {
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "Not allowed.", http.StatusMethodNotAllowed)
		return
	}
	// Set the type here: on Windows the system's own table can call .js plain text,
	// which browsers refuse for the app's modules.
	if t, ok := contentTypes[strings.ToLower(path.Ext(name))]; ok {
		w.Header().Set("Content-Type", t)
	} else {
		w.Header().Set("Content-Type", "application/octet-stream")
	}
	http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(b))
}

func (s *server) static(w http.ResponseWriter, r *http.Request) {
	name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
	if !fs.ValidPath(name) || strings.HasPrefix(name, "__") {
		http.NotFound(w, r)
		return
	}
	if b, ok := s.updatedFile(name); ok {
		s.serveBytes(w, r, name, b)
		return
	}
	b, err := fs.ReadFile(s.web, name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	s.serveBytes(w, r, name, b)
}

// page serves index.html with the data file's contents and the desktop script,
// ahead of the app's own scripts. Each page load becomes the one that saves.
func (s *server) page(w http.ResponseWriter, r *http.Request) {
	html, err := fs.ReadFile(s.web, "index.html")
	if err != nil {
		http.Error(w, "The app's files are missing from this build.", http.StatusInternalServerError)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		http.Error(w, "Not allowed.", http.StatusMethodNotAllowed)
		return
	}
	session, data := s.store.newSession()
	boot, err := json.Marshal(map[string]any{
		"session": session, "data": data, "version": version, "notice": startNotice,
		"fileName": filepath.Base(s.store.path), "path": s.store.path, "updatedData": s.updatedAt(), "window": s.windowed.Load(),
	})
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	// json.Marshal escapes <, > and &, so the data can't end the script early.
	inject := []byte("\n<script>window.__LASTZ_BOOT__=" + string(boot) + ";</script>\n<script src=\"__desktop.js\"></script>")
	at := bytes.Index(html, []byte("<meta charset=\"utf-8\">"))
	if at < 0 {
		http.Error(w, "This build's index.html is missing its charset line.", http.StatusInternalServerError)
		return
	}
	at += len("<meta charset=\"utf-8\">")
	out := append(append(append([]byte{}, html[:at]...), inject...), html[at:]...)
	s.serveBytes(w, r, "index.html", out)
}

// startNotice is shown in the page once, when start-up had something to say
// (a data file that couldn't be read, say).
var startNotice string

// ---------- the window ----------

func (s *server) setShow(f func()) {
	s.showMu.Lock()
	s.show = f
	s.showMu.Unlock()
}

// showApp is asked for by a second copy of the program started with the same
// data file: the app's window comes to the front, or the browser opens it.
func (s *server) showApp(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost || !s.fromPage(r) {
		http.Error(w, "Not allowed.", http.StatusForbidden)
		return
	}
	s.showMu.Lock()
	show := s.show
	s.showMu.Unlock()
	if show != nil {
		show()
	} else {
		openBrowser(fmt.Sprintf("http://127.0.0.1:%d/", s.port))
	}
	w.WriteHeader(http.StatusNoContent)
}

// openLink opens a link to another site (a source, say) in the default
// browser: the app's window shows only the app.
func (s *server) openLink(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost || !s.fromPage(r) {
		http.Error(w, "Not allowed.", http.StatusForbidden)
		return
	}
	var body struct {
		URL string `json:"url"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, 8192)).Decode(&body); err != nil {
		http.Error(w, "The link couldn't be read.", http.StatusBadRequest)
		return
	}
	u, err := url.Parse(body.URL)
	if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" || u.User != nil {
		http.Error(w, "Only web links can be opened.", http.StatusBadRequest)
		return
	}
	if err := openBrowser(u.String()); err != nil {
		http.Error(w, "The browser couldn't be opened: "+err.Error(), http.StatusInternalServerError)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ---------- saving ----------

func (s *server) saveData(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost || !s.fromPage(r) {
		s.writeJSON(w, http.StatusForbidden, map[string]string{"error": "not from the app's page"})
		return
	}
	var c change
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, maxDataSize+1024*1024)).Decode(&c); err != nil {
		s.writeJSON(w, http.StatusBadRequest, map[string]string{"error": "the change couldn't be read"})
		return
	}
	switch err := s.store.apply(c); {
	case err == nil:
		w.WriteHeader(http.StatusNoContent)
	case errors.Is(err, errStale):
		s.writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
	case errors.Is(err, errBadChange):
		s.writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
	default:
		logf("Saving failed: %v", err)
		s.writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
	}
}

// ---------- downloads for the update check ----------

func sourceURL(u *url.URL) bool {
	if u.Scheme != "https" || u.User != nil || (u.Port() != "" && u.Port() != "443") {
		return false
	}
	for _, h := range sourceHosts {
		if strings.EqualFold(u.Hostname(), h) {
			return true
		}
	}
	return false
}

func (s *server) download(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet || !s.fromPage(r) {
		http.Error(w, "Not from the app's page.", http.StatusForbidden)
		return
	}
	u, err := url.Parse(r.URL.Query().Get("url"))
	if err != nil || !sourceURL(u) {
		http.Error(w, "Only the community sites the update check reads can be downloaded.", http.StatusForbidden)
		return
	}
	req, err := http.NewRequestWithContext(r.Context(), http.MethodGet, u.String(), nil)
	if err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	req.Header.Set("User-Agent", userAgent)
	req.Header.Set("Accept", "*/*")
	res, err := s.client.Do(req)
	if err != nil {
		http.Error(w, "the download failed: "+err.Error(), http.StatusBadGateway)
		return
	}
	defer res.Body.Close()
	if res.StatusCode/100 != 2 {
		http.Error(w, fmt.Sprintf("the site answered %s", res.Status), http.StatusBadGateway)
		return
	}
	body, err := io.ReadAll(io.LimitReader(res.Body, maxDownload+1))
	if err != nil {
		http.Error(w, "the download broke off: "+err.Error(), http.StatusBadGateway)
		return
	}
	if len(body) > maxDownload {
		http.Error(w, "the file is unexpectedly big", http.StatusBadGateway)
		return
	}
	w.Header().Set("Content-Type", "text/plain; charset=utf-8")
	w.Write(body)
}

// ---------- game data from an update check ----------
// The page rebuilds the game data files from the community sites and, when the
// player chooses, sends them here. They're kept in a folder next to the data
// file and served in place of the ones this build came with, until the player
// goes back to those or a new version of the program is used.

type updateInfo struct {
	Version   string `json:"version"`
	AppliedAt string `json:"appliedAt"`
}

func (s *server) updateInfo() (updateInfo, bool) {
	var info updateInfo
	b, err := os.ReadFile(filepath.Join(s.updates, "update.json"))
	if err != nil || json.Unmarshal(b, &info) != nil || info.Version != version {
		return info, false
	}
	return info, true
}

func (s *server) updatedAt() string {
	s.mu.Lock()
	defer s.mu.Unlock()
	if info, ok := s.updateInfo(); ok {
		return info.AppliedAt
	}
	return ""
}

func (s *server) updatedFile(name string) ([]byte, bool) {
	s.mu.Lock()
	defer s.mu.Unlock()
	if !isUpdatable(name) {
		return nil, false
	}
	if _, ok := s.updateInfo(); !ok {
		return nil, false
	}
	b, err := os.ReadFile(filepath.Join(s.updates, filepath.FromSlash(name)))
	return b, err == nil
}

func isUpdatable(name string) bool {
	for _, u := range updatable {
		if name == u {
			return true
		}
	}
	return false
}

func (s *server) update(w http.ResponseWriter, r *http.Request) {
	if (r.Method != http.MethodPost && r.Method != http.MethodDelete) || !s.fromPage(r) {
		s.writeJSON(w, http.StatusForbidden, map[string]string{"error": "not from the app's page"})
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if r.Method == http.MethodDelete {
		if err := os.RemoveAll(s.updates); err != nil {
			s.writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
		s.writeJSON(w, http.StatusOK, map[string]string{})
		return
	}
	var body struct {
		Files map[string]string `json:"files"`
	}
	if err := json.NewDecoder(http.MaxBytesReader(w, r.Body, int64(len(updatable))*maxUpdateFile)).Decode(&body); err != nil || len(body.Files) == 0 {
		s.writeJSON(w, http.StatusBadRequest, map[string]string{"error": "the game data couldn't be read"})
		return
	}
	for name, text := range body.Files {
		if !isUpdatable(name) || !strings.HasPrefix(text, "//") || len(text) > maxUpdateFile {
			s.writeJSON(w, http.StatusBadRequest, map[string]string{"error": name + " isn't game data an update can replace"})
			return
		}
	}
	// Write the new files beside the old ones, then switch over in one rename.
	next := s.updates + ".new"
	os.RemoveAll(next)
	for _, name := range updatable {
		text, ok := body.Files[name]
		if !ok {
			// Keep a file from an earlier update that this one leaves alone.
			old, err := os.ReadFile(filepath.Join(s.updates, filepath.FromSlash(name)))
			if _, valid := s.updateInfo(); err != nil || !valid {
				continue
			}
			text = string(old)
		}
		dest := filepath.Join(next, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(dest), 0o700); err != nil {
			s.failUpdate(w, next, err)
			return
		}
		if err := os.WriteFile(dest, []byte(text), 0o600); err != nil {
			s.failUpdate(w, next, err)
			return
		}
	}
	info := updateInfo{Version: version, AppliedAt: time.Now().UTC().Format(time.RFC3339)}
	b, _ := json.Marshal(info)
	if err := os.WriteFile(filepath.Join(next, "update.json"), b, 0o600); err != nil {
		s.failUpdate(w, next, err)
		return
	}
	os.RemoveAll(s.updates)
	if err := os.Rename(next, s.updates); err != nil {
		s.failUpdate(w, next, err)
		return
	}
	logf("Game data from the update check is now in use (%s). To go back to the data this version came with, use the update check's button, or delete that folder.", s.updates)
	s.writeJSON(w, http.StatusOK, map[string]string{"appliedAt": info.AppliedAt})
}

func (s *server) failUpdate(w http.ResponseWriter, next string, err error) {
	os.RemoveAll(next)
	s.writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "couldn't save the game data: " + err.Error()})
}

func (s *server) writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

func randomID() string {
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}
