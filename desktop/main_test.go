package main

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
	"testing/fstest"
)

func init() { openBrowser = func(string) error { return nil } }

func TestSourceHostsMatchTheApp(t *testing.T) {
	js, err := os.ReadFile("../src/sources/fetch.js")
	if err != nil {
		t.Fatal(err)
	}
	m := regexp.MustCompile(`SOURCE_HOSTS = \[([^\]]*)\]`).FindSubmatch(js)
	if m == nil {
		t.Fatal("SOURCE_HOSTS not found in src/sources/fetch.js")
	}
	var hosts []string
	if err := json.Unmarshal([]byte("["+string(m[1])+"]"), &hosts); err != nil {
		t.Fatal(err)
	}
	if strings.Join(hosts, ",") != strings.Join(sourceHosts, ",") {
		t.Fatalf("the app reads %v but the desktop app allows %v", hosts, sourceHosts)
	}
}

func readFile(t *testing.T, path string) dataFile {
	t.Helper()
	b, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	var f dataFile
	if err := json.Unmarshal(b, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

func TestStore(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, dataName)
	st, notes, err := openStore(path)
	if err != nil {
		t.Fatal(err)
	}
	if f := readFile(t, path); f.Format != dataFormat || f.Version != 1 || len(f.Data) != 0 || len(notes) != 1 {
		t.Fatalf("new file: %+v, notes %v", f, notes)
	}
	// Before any page is served (restarted with the app open), a tab may carry on.
	if err := st.apply(change{Session: "earlier", Set: map[string]string{keyPrefix + "z": "1"}}); err != nil {
		t.Fatal(err)
	}
	if err := st.apply(change{Session: "another", Remove: []string{keyPrefix + "z"}}); !errors.Is(err, errStale) {
		t.Fatalf("a second tab saved too: %v", err)
	}
	session, _ := st.newSession()
	if err := st.apply(change{Session: "earlier", Remove: []string{keyPrefix + "z"}}); !errors.Is(err, errStale) {
		t.Fatalf("the earlier tab saved after a page load: %v", err)
	}
	delete(st.data, keyPrefix+"z")
	if err := st.apply(change{Session: "nope", Set: map[string]string{keyPrefix + "a": "1"}}); !errors.Is(err, errStale) {
		t.Fatalf("wrong session saved: %v", err)
	}
	if err := st.apply(change{Session: session, Set: map[string]string{"other": "1"}}); !errors.Is(err, errBadChange) {
		t.Fatalf("a key that isn't the app's was saved: %v", err)
	}
	if err := st.apply(change{Session: session, Set: map[string]string{keyPrefix + "a": "1", keyPrefix + "b": `{"x":"<2>"}`}}); err != nil {
		t.Fatal(err)
	}
	if err := st.apply(change{Session: session, Remove: []string{keyPrefix + "a"}}); err != nil {
		t.Fatal(err)
	}
	if f := readFile(t, path); len(f.Data) != 1 || f.Data[keyPrefix+"b"] != `{"x":"<2>"}` {
		t.Fatalf("saved: %+v", f.Data)
	}
	// A newer page load takes over.
	next, data := st.newSession()
	if data[keyPrefix+"b"] == "" || st.apply(change{Session: session, Set: map[string]string{keyPrefix + "c": "1"}}) != errStale {
		t.Fatal("the older page still saves")
	}
	if err := st.apply(change{Session: next, Set: map[string]string{keyPrefix + "c": "1"}}); err != nil {
		t.Fatal(err)
	}

	// Reopened: same data, and a backup of it.
	st2, notes, err := openStore(path)
	if err != nil || len(st2.data) != 2 || len(notes) != 1 || !strings.Contains(notes[0], backupName) {
		t.Fatalf("reopen: %v %v %v", st2, notes, err)
	}
	if f := readFile(t, filepath.Join(dir, backupName)); len(f.Data) != 2 {
		t.Fatalf("backup: %+v", f)
	}
}

func TestUnreadableFileIsKept(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, dataName)
	os.WriteFile(path, []byte("not json"), 0o600)
	st, notes, err := openStore(path)
	if err != nil || len(st.data) != 0 || !strings.Contains(strings.Join(notes, " "), "renamed") {
		t.Fatalf("%v %v", notes, err)
	}
	aside, _ := filepath.Glob(filepath.Join(dir, "LastZSimulator-data.unreadable-*.json"))
	if len(aside) != 1 {
		t.Fatalf("moved aside: %v", aside)
	}
	if b, _ := os.ReadFile(aside[0]); string(b) != "not json" {
		t.Fatal("the unreadable file was changed")
	}

	os.WriteFile(path, []byte(`{"format":"last-z-simulator-data","version":2,"data":{}}`), 0o600)
	if _, _, err := openStore(path); err == nil || !strings.Contains(err.Error(), "newer version") {
		t.Fatalf("a newer file was opened: %v", err)
	}
}

func testServer(t *testing.T) (*server, string) {
	t.Helper()
	dir := t.TempDir()
	st, _, err := openStore(filepath.Join(dir, dataName))
	if err != nil {
		t.Fatal(err)
	}
	web := fstest.MapFS{
		"index.html":           {Data: []byte("<!DOCTYPE html>\n<html>\n<head>\n<meta charset=\"utf-8\">\n<title>x</title>\n</head></html>")},
		"src/app.js":           {Data: []byte("export {};")},
		"src/research-data.js": {Data: []byte("// built in\n")},
	}
	return newServer(st, 47811, web, []byte("/* shim */"), filepath.Join(dir, updateDir)), dir
}

func do(s *server, method, target, body string, header map[string]string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, target, strings.NewReader(body))
	r.Host = "127.0.0.1:47811"
	for k, v := range header {
		if k == "Host" {
			r.Host = v
		} else {
			r.Header.Set(k, v)
		}
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, r)
	return w
}

var fromApp = map[string]string{"X-LastZ": "1", "Content-Type": "application/json"}

func bootOf(t *testing.T, html string) map[string]any {
	t.Helper()
	m := regexp.MustCompile(`window.__LASTZ_BOOT__=(.*?);</script>`).FindStringSubmatch(html)
	if m == nil {
		t.Fatalf("no boot data in %q", html)
	}
	var boot map[string]any
	if err := json.Unmarshal([]byte(m[1]), &boot); err != nil {
		t.Fatal(err)
	}
	return boot
}

func TestServer(t *testing.T) {
	s, dir := testServer(t)

	if w := do(s, "GET", "/", "", map[string]string{"Host": "evil.example:47811"}); w.Code != http.StatusMisdirectedRequest {
		t.Fatalf("another host was answered: %d", w.Code)
	}
	if w := do(s, "GET", "/src/app.js", "", nil); w.Code != 200 || w.Header().Get("Content-Type") != "text/javascript; charset=utf-8" {
		t.Fatalf("module: %d %q", w.Code, w.Header().Get("Content-Type"))
	}
	if w := do(s, "GET", "/../main.go", "", nil); w.Code != 404 {
		t.Fatalf("outside the app: %d", w.Code)
	}

	page := do(s, "GET", "/", "", nil)
	html := page.Body.String()
	if page.Code != 200 || !strings.Contains(html, "<meta charset=\"utf-8\">\n<script>window.__LASTZ_BOOT__=") || !strings.Contains(html, `<script src="__desktop.js"></script>`) {
		t.Fatalf("page: %d %s", page.Code, html)
	}
	boot := bootOf(t, html)
	session := boot["session"].(string)
	if boot["fileName"] != dataName || boot["updatedData"] != "" {
		t.Fatalf("boot: %v", boot)
	}

	save := `{"session":"` + session + `","set":{"lastz-research-sim:x":"</script><b>"},"remove":[]}`
	if w := do(s, "POST", "/__data", save, map[string]string{"Content-Type": "application/json"}); w.Code != 403 {
		t.Fatalf("saved without the header: %d", w.Code)
	}
	if w := do(s, "POST", "/__data", save, map[string]string{"X-LastZ": "1", "Origin": "https://evil.example"}); w.Code != 403 {
		t.Fatalf("saved from another site: %d", w.Code)
	}
	if w := do(s, "POST", "/__data", save, map[string]string{"X-LastZ": "1", "Origin": "http://127.0.0.1:47811"}); w.Code != 204 {
		t.Fatalf("save: %d %s", w.Code, w.Body)
	}
	if f := readFile(t, filepath.Join(dir, dataName)); f.Data["lastz-research-sim:x"] != "</script><b>" {
		t.Fatalf("file: %+v", f)
	}
	// The saved value can't break out of the page's script.
	html = do(s, "GET", "/", "", nil).Body.String()
	if strings.Contains(html, "</script><b>") || bootOf(t, html)["data"].(map[string]any)["lastz-research-sim:x"] != "</script><b>" {
		t.Fatalf("page with data: %s", html)
	}
	if w := do(s, "POST", "/__data", save, fromApp); w.Code != http.StatusConflict {
		t.Fatalf("the older page saved: %d", w.Code)
	}

	if w := do(s, "GET", "/__fetch?url="+"https://example.com/", "", fromApp); w.Code != 403 {
		t.Fatalf("download from another site: %d", w.Code)
	}
	if w := do(s, "GET", "/__fetch?url="+"http://ztools.co.uk/", "", fromApp); w.Code != 403 {
		t.Fatalf("plain http download: %d", w.Code)
	}
	if w := do(s, "GET", "/__fetch?url="+"https://ztools.co.uk/", "", nil); w.Code != 403 {
		t.Fatalf("download without the header: %d", w.Code)
	}
}

func TestUpdates(t *testing.T) {
	s, dir := testServer(t)
	get := func() string { return do(s, "GET", "/src/research-data.js", "", nil).Body.String() }
	if w := do(s, "POST", "/__update", `{"files":{"src/app.js":"// x"}}`, fromApp); w.Code != 400 {
		t.Fatalf("replaced a file that isn't game data: %d", w.Code)
	}
	if w := do(s, "POST", "/__update", `{"files":{"src/research-data.js":"// new\n"}}`, nil); w.Code != 403 {
		t.Fatalf("update without the header: %d", w.Code)
	}
	if w := do(s, "POST", "/__update", `{"files":{"src/research-data.js":"// new\n"}}`, fromApp); w.Code != 200 {
		t.Fatalf("update: %d %s", w.Code, w.Body)
	}
	if get() != "// new\n" || bootOf(t, do(s, "GET", "/", "", nil).Body.String())["updatedData"] == "" {
		t.Fatal("the update isn't served")
	}
	// A later update of other files keeps this one.
	if w := do(s, "POST", "/__update", `{"files":{"src/tank-data.js":"// tank\n"}}`, fromApp); w.Code != 200 || get() != "// new\n" {
		t.Fatalf("second update: %d %q", w.Code, get())
	}
	// Another version of the program ignores it.
	version = "other"
	if get() != "// built in\n" {
		t.Fatal("another version used the update")
	}
	version = "dev"
	if w := do(s, "DELETE", "/__update", "", fromApp); w.Code != 200 || get() != "// built in\n" {
		t.Fatalf("going back: %d %q", w.Code, get())
	}
	if _, err := os.Stat(filepath.Join(dir, updateDir)); !os.IsNotExist(err) {
		t.Fatal("the update folder is still there")
	}
}

func TestPing(t *testing.T) {
	s, _ := testServer(t)
	w := do(s, "GET", "/__ping", "", nil)
	b, _ := io.ReadAll(w.Body)
	if !strings.Contains(string(b), `"app":"last-z-simulator"`) {
		t.Fatalf("ping: %s", b)
	}
}

func TestShowAndLinks(t *testing.T) {
	s, _ := testServer(t)
	var opened []string
	openBrowser = func(u string) error { opened = append(opened, u); return nil }
	defer func() { openBrowser = func(string) error { return nil } }()

	// A second copy asks to show the app: the browser opens it, or the window comes forward.
	if w := do(s, "POST", "/__show", "", map[string]string{"X-LastZ": "1"}); w.Code != 204 || len(opened) != 1 || opened[0] != "http://127.0.0.1:47811/" {
		t.Fatalf("show: %d %v", w.Code, opened)
	}
	shown := 0
	s.setShow(func() { shown++ })
	if w := do(s, "POST", "/__show", "", map[string]string{"X-LastZ": "1"}); w.Code != 204 || shown != 1 || len(opened) != 1 {
		t.Fatalf("show window: %d %d", w.Code, shown)
	}
	if w := do(s, "POST", "/__show", "", nil); w.Code != 403 || shown != 1 {
		t.Fatalf("show without the header: %d", w.Code)
	}

	// Links to other sites open in the browser; nothing else does.
	if w := do(s, "POST", "/__open", `{"url":"https://ztools.co.uk/tools/research/"}`, fromApp); w.Code != 204 || opened[len(opened)-1] != "https://ztools.co.uk/tools/research/" {
		t.Fatalf("open: %d %v", w.Code, opened)
	}
	for _, bad := range []string{`{"url":"file:///C:/Windows/notepad.exe"}`, `{"url":"javascript:alert(1)"}`, `{"url":"https://user@example.com/"}`, `{"url":"/relative"}`} {
		if w := do(s, "POST", "/__open", bad, fromApp); w.Code != 400 {
			t.Fatalf("opened %s: %d", bad, w.Code)
		}
	}
	if w := do(s, "POST", "/__open", `{"url":"https://example.com/"}`, map[string]string{"X-LastZ": "1", "Origin": "https://evil.example"}); w.Code != 403 {
		t.Fatalf("open from another site: %d", w.Code)
	}
	if len(opened) != 2 {
		t.Fatalf("opened: %v", opened)
	}

	// The page knows whether it's in the window.
	if bootOf(t, do(s, "GET", "/", "", nil).Body.String())["window"] != false {
		t.Fatal("window by default")
	}
	s.windowed.Store(true)
	if bootOf(t, do(s, "GET", "/", "", nil).Body.String())["window"] != true {
		t.Fatal("window not said")
	}
}

func TestIconAndResources(t *testing.T) {
	// The resource generator runs and writes an object file.
	out := filepath.Join(t.TempDir(), "rsrc.syso")
	cmd := exec.Command("go", "run", "./cmd/mkres", "2026-12-31-abc1234", out)
	if b, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("mkres: %v %s", err, b)
	}
	if fi, err := os.Stat(out); err != nil || fi.Size() < 10000 {
		t.Fatalf("resources: %v %v", fi, err)
	}
}
