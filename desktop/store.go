package main

// The data file: everything the app saves, in the same format as the app's
// "Save to a file" (src/datafile.js), so either can open the other's files.
// Accounts with a password are stored encrypted by the app; this program never
// sees their contents.

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

const (
	dataFormat  = "last-z-simulator-data"
	dataVersion = 1
	keyPrefix   = "lastz-research-sim:" // every key the app saves starts with this
	maxDataSize = 25 * 1024 * 1024      // as src/datafile.js accepts
)

var errStale = errors.New("another tab saves the data now")

type dataFile struct {
	Format  string            `json:"format"`
	Version int               `json:"version"`
	SavedAt string            `json:"savedAt"`
	Data    map[string]string `json:"data"`
}

type store struct {
	mu      sync.Mutex
	path    string
	data    map[string]string
	session string // the page that may save; a newer page load takes over
}

// openStore reads the data file at path, or starts an empty one. Notes say what
// happened, for the console. A file this program can't read is moved aside,
// never overwritten.
func openStore(path string) (*store, []string, error) {
	s := &store{path: path, data: map[string]string{}}
	var notes []string
	raw, err := os.ReadFile(path)
	switch {
	case errors.Is(err, os.ErrNotExist):
		notes = append(notes, "A new data file was created.")
	case err != nil:
		return nil, nil, fmt.Errorf("couldn't read the data file %s: %w", path, err)
	default:
		data, problem := parseData(raw)
		if problem == errNewer {
			return nil, nil, fmt.Errorf("the data file %s was saved by a newer version of Last Z Simulator: use that version, so nothing in it is lost", path)
		}
		if problem != nil {
			aside := strings.TrimSuffix(path, ".json") + ".unreadable-" + time.Now().Format("20060102-150405") + ".json"
			if err := os.Rename(path, aside); err != nil {
				return nil, nil, fmt.Errorf("the data file %s can't be read (%v) and couldn't be moved aside: %w", path, problem, err)
			}
			notes = append(notes, fmt.Sprintf("The data file couldn't be read (%v), so it was renamed %s and a new one was started.", problem, filepath.Base(aside)))
		} else {
			s.data = data
			backup := filepath.Join(filepath.Dir(path), backupName)
			if err := os.WriteFile(backup, raw, 0o600); err == nil {
				notes = append(notes, fmt.Sprintf("A copy of the data as it was at start-up is in %s.", backupName))
			}
		}
	}
	if err := s.save(); err != nil {
		return nil, nil, err
	}
	return s, notes, nil
}

var errNewer = errors.New("saved by a newer version")

// parseData checks a data file and returns its saved keys.
func parseData(raw []byte) (map[string]string, error) {
	if len(raw) > maxDataSize {
		return nil, errors.New("it's too big")
	}
	var f struct {
		Format  string                     `json:"format"`
		Version int                        `json:"version"`
		Data    map[string]json.RawMessage `json:"data"`
	}
	if err := json.Unmarshal(raw, &f); err != nil {
		return nil, errors.New("it isn't JSON")
	}
	if f.Format != dataFormat || f.Data == nil {
		return nil, errors.New("it isn't a Last Z Simulator data file")
	}
	if f.Version > dataVersion {
		return nil, errNewer
	}
	data := map[string]string{}
	for k, v := range f.Data {
		var text string
		if strings.HasPrefix(k, keyPrefix) && json.Unmarshal(v, &text) == nil {
			data[k] = text
		}
	}
	return data, nil
}

// newSession makes the page being served the one that saves, and returns its
// id and the data it starts from.
func (s *store) newSession() (string, map[string]string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.session = randomID()
	data := make(map[string]string, len(s.data))
	for k, v := range s.data {
		data[k] = v
	}
	return s.session, data
}

type change struct {
	Session string            `json:"session"`
	Set     map[string]string `json:"set"`
	Remove  []string          `json:"remove"`
}

var errBadChange = errors.New("bad change")

// apply saves a page's changes to the data file.
func (s *store) apply(c change) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	if c.Session == "" || (s.session != "" && c.Session != s.session) {
		return errStale
	}
	// Restarted with the app still open in a tab: that tab carries on saving,
	// until a page is loaded again.
	s.session = c.Session
	size := 0
	for k, v := range s.data {
		if _, gone := c.Set[k]; !gone {
			size += len(k) + len(v)
		}
	}
	for k, v := range c.Set {
		if !strings.HasPrefix(k, keyPrefix) {
			return fmt.Errorf("%w: %q isn't one of the app's keys", errBadChange, k)
		}
		size += len(k) + len(v)
	}
	for _, k := range c.Remove {
		if !strings.HasPrefix(k, keyPrefix) {
			return fmt.Errorf("%w: %q isn't one of the app's keys", errBadChange, k)
		}
	}
	if size > maxDataSize {
		return fmt.Errorf("%w: the data would be bigger than the data file allows", errBadChange)
	}
	for k, v := range c.Set {
		s.data[k] = v
	}
	for _, k := range c.Remove {
		delete(s.data, k)
	}
	return s.save()
}

// save writes the data file: to a temporary file first, which then replaces
// the old one, so a crash mid-write can't leave half a file.
func (s *store) save() error {
	text, err := json.MarshalIndent(dataFile{dataFormat, dataVersion, time.Now().UTC().Format("2006-01-02T15:04:05.000Z"), s.data}, "", " ")
	if err != nil {
		return err
	}
	tmp := s.path + ".saving"
	if err := os.WriteFile(tmp, text, 0o600); err != nil {
		return fmt.Errorf("couldn't write the data file: %w", err)
	}
	// Antivirus and backup tools briefly lock files on Windows: try a few times.
	for attempt := 0; ; attempt++ {
		err = os.Rename(tmp, s.path)
		if err == nil || attempt == 10 {
			break
		}
		time.Sleep(100 * time.Millisecond)
	}
	if err != nil {
		os.Remove(tmp)
		return fmt.Errorf("couldn't replace the data file: %w", err)
	}
	return nil
}
