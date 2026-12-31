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
		want.State = suspicion.State{Level: 3, Failed: true, Asking: 3, Asked: 3, Paused: true}
		if err := s.SaveProgress("c", "s", want, nil, nil, time.Now()); err != nil {
			t.Fatal(err)
		}
		s.Close()
	}
}

// Раньше вопрос был один, на делении 4. Начатый вопрос после обновления остаётся на месте.
func TestOldQuestionBecomesLevelFour(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.db")
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(schema + migrations[0] + `PRAGMA user_version = 1;
		INSERT INTO progress (course, scene, line, suspicion, failed, asking, asked) VALUES
			('c', 'asking', 'l2', 4, 1, 1, 1), ('c', 'calm', 'l3', 1, 0, 0, 0)`); err != nil {
		t.Fatal(err)
	}
	db.Close()

	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	for scene, want := range map[string]Progress{
		"asking": {Line: "l2", State: suspicion.State{Level: 4, Failed: true, Asking: 4, Asked: 4}},
		"calm":   {Line: "l3", State: suspicion.State{Level: 1}},
	} {
		if got, err := s.Progress("c", scene); err != nil || got != want {
			t.Errorf("%s: получили %+v, ждали %+v (%v)", scene, got, want, err)
		}
	}
}
