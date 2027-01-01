package store

import (
	"path/filepath"
	"testing"
	"time"
)

// От удалённого человека не остаётся ни строки ни в одной таблице, где есть user_id, а чужие строки целы.
func TestDeleteUser(t *testing.T) {
	s, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer s.Close()
	now := time.Unix(1_800_000_000, 0)
	var ids []int64
	for _, email := range []string{"a@b.c", "d@e.f"} {
		u, err := s.AddUser(email, "хеш", now)
		if err != nil {
			t.Fatal(err)
		}
		l := s.Learner(u.ID)
		for _, err := range []error{
			s.AddSession(email, u.ID, now.Add(time.Hour), now),
			l.SaveProgress("c", "s", Progress{Line: "l"}, []string{"w"}, []LineCard{{ID: "l"}}, now),
			l.LogAnswer(Answer{Course: "c", At: now}),
			l.SaveForm("c", "she"),
		} {
			if err != nil {
				t.Fatal(err)
			}
		}
		ids = append(ids, u.ID)
	}

	var tables []string
	rows, err := s.db.Query(`SELECT m.name FROM sqlite_master m JOIN pragma_table_info(m.name) p
		WHERE m.type = 'table' AND p.name = 'user_id'`)
	if err != nil {
		t.Fatal(err)
	}
	for rows.Next() {
		var name string
		if err := rows.Scan(&name); err != nil {
			t.Fatal(err)
		}
		tables = append(tables, name)
	}
	rows.Close()
	if len(tables) < 5 {
		t.Fatalf("таблиц с user_id всего %d: %v", len(tables), tables)
	}

	count := func(table string, id int64) (n int) {
		t.Helper()
		if err := s.db.QueryRow(`SELECT COUNT(*) FROM `+table+` WHERE user_id = ?`, id).Scan(&n); err != nil {
			t.Fatal(err)
		}
		return n
	}
	for _, table := range tables {
		if count(table, ids[0]) == 0 {
			t.Fatalf("тест ничего не положил в %s", table)
		}
	}
	if err := s.DeleteUser(ids[0]); err != nil {
		t.Fatal(err)
	}
	for _, table := range tables {
		if n := count(table, ids[0]); n != 0 {
			t.Errorf("в %s осталось строк: %d", table, n)
		}
		if count(table, ids[1]) == 0 {
			t.Errorf("в %s пропали чужие строки", table)
		}
	}
	if u, err := s.UserByEmail("a@b.c"); err != nil || u.ID != 0 {
		t.Errorf("человек остался: %+v, %v", u, err)
	}
}
