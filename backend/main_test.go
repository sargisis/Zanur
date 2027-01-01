package main

import "testing"

// Без любого из этих сроков медленные соединения копятся, пока сервер не ляжет.
func TestServerHasTimeouts(t *testing.T) {
	s := newServer("", nil)
	if s.ReadHeaderTimeout <= 0 || s.ReadTimeout <= 0 || s.WriteTimeout <= 0 || s.IdleTimeout <= 0 {
		t.Errorf("сервер ждёт вечно: %+v", s)
	}
}
