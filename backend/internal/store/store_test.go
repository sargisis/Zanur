package store

import (
	"database/sql"
	"path/filepath"
	"testing"
	"time"

	"zanur/internal/suspicion"
)

// База, созданная до шкалы подозрения, обновляется без потери прогресса.
func TestOldDatabaseKeepsProgress(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.db")
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(schema + `INSERT INTO progress (course, scene, line, finished) VALUES ('c', 's', 'l2', 0)`); err != nil {
		t.Fatal(err)
	}
	db.Close()

	want := Progress{Line: "l2"}
	for range 2 { // второй раз открываем уже обновлённую базу
		s, err := Open(path)
		if err != nil {
			t.Fatal(err)
		}
		got, err := s.Progress("c", "s")
		if err != nil || got != want {
			t.Fatalf("получили %+v, ждали %+v (%v)", got, want, err)
		}
		want.State = suspicion.State{Level: 4, Failed: true, Asking: true, Asked: true}
		if err := s.SaveProgress("c", "s", want, nil, time.Now()); err != nil {
			t.Fatal(err)
		}
		s.Close()
	}
}
