package main

import (
	"net/http/httptest"
	"testing"
)

// Без любого из этих сроков медленные соединения копятся, пока сервер не ляжет.
func TestServerHasTimeouts(t *testing.T) {
	s := newServer("", nil)
	if s.ReadHeaderTimeout <= 0 || s.ReadTimeout <= 0 || s.WriteTimeout <= 0 || s.IdleTimeout <= 0 {
		t.Errorf("сервер ждёт вечно: %+v", s)
	}
}

func TestPictures(t *testing.T) {
	h := pictures("../frontend/public")
	for path, want := range map[string]int{
		"/scenes/uk-ru/train.svg": 200, "/scenes/uk-ru/hero.png": 200, "/scenes/uk-ru/": 404, "/scenes/uk-ru/../../theme.js": 404, "/scenes/uk-ru/no.svg": 404,
	} {
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != want {
			t.Errorf("%s: %d, ждали %d", path, w.Code, want)
		}
	}
}
