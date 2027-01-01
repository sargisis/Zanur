package store

import (
	"database/sql"
	"path/filepath"
	"strings"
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
		got, err := s.Learner(1).Progress("c", "s")
		if err != nil || got != want {
			t.Fatalf("получили %+v, ждали %+v (%v)", got, want, err)
		}
		want.State = suspicion.State{Level: 3, Failed: true, Asking: 3, Asked: 3, Paused: true}
		if err := s.Learner(1).SaveProgress("c", "s", want, nil, nil, time.Now()); err != nil {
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
		if got, err := s.Learner(1).Progress("c", scene); err != nil || got != want {
			t.Errorf("%s: получили %+v, ждали %+v (%v)", scene, got, want, err)
		}
	}
}

// Прогресс, накопленный до аккаунтов, целиком достаётся первому, кто зарегистрировался, и только ему.
func TestOldProgressGoesToFirstUser(t *testing.T) {
	path := filepath.Join(t.TempDir(), "old.db")
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := db.Exec(schema + migrations[0] + migrations[1] + migrations[2] + `PRAGMA user_version = 3;
		INSERT INTO progress (course, scene, line, suspicion, asked, paused) VALUES ('c', 's', 'l2', 2, 3, 1);
		INSERT INTO cards (course, word, due, failed, fsrs) VALUES ('c', 'w', 10, 1, '{}');
		INSERT INTO line_cards (course, line, stage, due, failed, fsrs) VALUES ('c', 'l1', 2, 10, 1, '{}');
		INSERT INTO answers (course, kind, item, text, verdict, at) VALUES ('c', 'scene', 'l1', 'x', 'wrong', 5)`); err != nil {
		t.Fatal(err)
	}
	db.Close()

	s, err := Open(path)
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	now := time.Unix(100, 0)
	for i, email := range []string{"first@test", "second@test"} {
		u, err := s.AddUser(email, "хеш", now)
		if err != nil {
			t.Fatal(err)
		}
		l := s.Learner(u.ID)
		p, err1 := l.Progress("c", "s")
		cards, err2 := l.Due("c", now)
		lines, err3 := l.DueLines("c", now)
		if err1 != nil || err2 != nil || err3 != nil {
			t.Fatal(err1, err2, err3)
		}
		if i == 1 {
			if p != (Progress{}) || len(cards)+len(lines) != 0 {
				t.Errorf("второму достался чужой прогресс: %+v %v %v", p, cards, lines)
			}
			continue
		}
		if want := (Progress{Line: "l2", State: suspicion.State{Level: 2, Asked: 3, Paused: true}}); p != want {
			t.Errorf("место в сцене: %+v", p)
		}
		if len(cards) != 1 || cards[0].Word != "w" || !cards[0].Failed {
			t.Errorf("слова: %+v", cards)
		}
		if len(lines) != 1 || lines[0].ID != "l1" || lines[0].Stage != 2 || !lines[0].Failed {
			t.Errorf("реплики: %+v", lines)
		}
	}
	var answers int
	if err := s.db.QueryRow(`SELECT count(*) FROM answers WHERE user_id = 1`).Scan(&answers); err != nil || answers != 1 {
		t.Errorf("ответов %d (%v)", answers, err)
	}
}

// Уборка просроченных сессий идёт по индексу, а не читает всю таблицу. Индекс должен появиться в любой базе:
// в новой, в созданной до него и в созданной коммитом, который добавлял его прямо в четвёртую миграцию.
func TestSessionCleanupUsesIndex(t *testing.T) {
	four := schema + strings.Join(migrations[:4], "") + `PRAGMA user_version = 4;`
	for name, before := range map[string]string{
		"новая": "", "без индекса": four, "с индексом": four + `CREATE INDEX sessions_expires ON sessions (expires);`,
	} {
		path := filepath.Join(t.TempDir(), "test.db")
		db, err := sql.Open("sqlite3", path)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := db.Exec(before); err != nil {
			t.Fatal(name, err)
		}
		db.Close()
		s, err := Open(path)
		if err != nil {
			t.Errorf("%s база не открылась: %v", name, err)
			continue
		}
		var id, parent, unused int
		var plan string
		err = s.db.QueryRow(`EXPLAIN QUERY PLAN DELETE FROM sessions WHERE expires <= 5`).Scan(&id, &parent, &unused, &plan)
		if err != nil || !strings.Contains(plan, "sessions_expires") {
			t.Errorf("%s база, план запроса: %s (%v)", name, plan, err)
		}
		s.Close()
	}
}
