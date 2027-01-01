package main

import (
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

func TestPages(t *testing.T) {
	root := t.TempDir()
	for name, text := range map[string]string{
		"secret.txt": "секрет", "site/index.html": "сайт", "site/assets/a-1.js": "код", "site/voice/m.bin": "голос",
		"app/index.html": "приложение", "app/_expo/static/b-2.js": "код приложения",
	} {
		file := filepath.Join(root, filepath.FromSlash(name))
		if err := os.MkdirAll(filepath.Dir(file), 0o755); err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(file, []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	h := pages(filepath.Join(root, "site"), filepath.Join(root, "app"))
	const forever = "public, max-age=31536000, immutable"
	for _, c := range []struct {
		method, path      string
		code              int
		body, kind, cache string
	}{
		{"GET", "/", 200, "сайт", "text/html", "no-cache"},
		{"GET", "/assets/a-1.js", 200, "код", "text/javascript", forever},
		{"GET", "/voice/m.bin", 200, "голос", "application/octet-stream", "no-cache"},
		{"GET", "/app/", 200, "приложение", "text/html", "no-cache"},
		{"GET", "/app/_expo/static/b-2.js", 200, "код приложения", "text/javascript", forever},
		{"GET", "/app", 301, "", "", ""},
		{"GET", "/no", 404, "сайт", "text/html", "no-cache"},
		{"GET", "/app/no", 404, "сайт", "text/html", "no-cache"},
		{"GET", "/assets/no.js", 404, "сайт", "text/html", "no-cache"},
		{"GET", "/assets/", 404, "сайт", "text/html", "no-cache"}, // список файлов не показываем
		{"GET", "/../secret.txt", 404, "сайт", "text/html", "no-cache"},
		{"GET", "/app/../../secret.txt", 404, "сайт", "text/html", "no-cache"},
		{"POST", "/", 405, "", "", ""},
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(c.method, c.path, nil))
		if w.Code != c.code {
			t.Errorf("%s %s: код %d, ждали %d", c.method, c.path, w.Code, c.code)
		}
		if c.body != "" && w.Body.String() != c.body {
			t.Errorf("%s: %q, ждали %q", c.path, w.Body, c.body)
		}
		if got := w.Header().Get("Content-Type"); !strings.HasPrefix(got, c.kind) {
			t.Errorf("%s: тип %q, ждали %q", c.path, got, c.kind)
		}
		if got := w.Header().Get("Cache-Control"); got != c.cache {
			t.Errorf("%s: Cache-Control %q, ждали %q", c.path, got, c.cache)
		}
	}
}

// Без сборки сервер всё равно работает: при разработке страницы отдаёт Vite.
func TestPagesWithoutBuild(t *testing.T) {
	w := httptest.NewRecorder()
	pages(filepath.Join(t.TempDir(), "no"), filepath.Join(t.TempDir(), "no")).ServeHTTP(w, httptest.NewRequest("GET", "/", nil))
	if w.Code != 404 {
		t.Errorf("код %d, ждали 404", w.Code)
	}
}

func TestSendTime(t *testing.T) {
	if got := sendTime(33 << 20); got < 15*time.Minute {
		t.Errorf("модель голоса на медленном интернете не докачается: %v", got)
	}
}
