// Package store хранит прогресс в SQLite. У каждого курса он свой.
package store

import (
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	_ "github.com/mattn/go-sqlite3"

	"zanur/internal/review"
	"zanur/internal/suspicion"
)

const schema = `
CREATE TABLE IF NOT EXISTS progress (
	course   TEXT NOT NULL,
	scene    TEXT NOT NULL,
	line     TEXT NOT NULL,              -- реплика, на которой остановились
	finished INTEGER NOT NULL DEFAULT 0,
	PRIMARY KEY (course, scene)
);
CREATE TABLE IF NOT EXISTS cards (
	course TEXT NOT NULL,
	word   TEXT NOT NULL,
	due    INTEGER NOT NULL,             -- unix, секунды
	failed INTEGER NOT NULL DEFAULT 0,   -- уже ошибся в текущем повторении
	fsrs   TEXT NOT NULL,                -- состояние FSRS в JSON
	PRIMARY KEY (course, word)
);
CREATE TABLE IF NOT EXISTS answers (
	id      INTEGER PRIMARY KEY,
	course  TEXT NOT NULL,
	kind    TEXT NOT NULL,               -- scene, review или line_<ступень>
	item    TEXT NOT NULL,               -- id реплики или ключ слова
	text    TEXT NOT NULL,
	verdict TEXT NOT NULL,
	at      INTEGER NOT NULL
);`

// migrations обновляют базу по порядку. Сколько уже выполнено, помнит PRAGMA user_version.
// Старые строки не меняй, новые добавляй в конец.
var migrations = []string{
	`ALTER TABLE progress ADD COLUMN suspicion INTEGER NOT NULL DEFAULT 0;
	 ALTER TABLE progress ADD COLUMN failed INTEGER NOT NULL DEFAULT 0;
	 ALTER TABLE progress ADD COLUMN asking INTEGER NOT NULL DEFAULT 0;
	 ALTER TABLE progress ADD COLUMN asked INTEGER NOT NULL DEFAULT 0;`,
	// Вопросов стало несколько: asking и asked теперь хранят деление шкалы. Прежний вопрос был на 4.
	`ALTER TABLE progress ADD COLUMN paused INTEGER NOT NULL DEFAULT 0;
	 UPDATE progress SET asking = asking * 4, asked = asked * 4;`,
	// Пройденные реплики повторяются по ступеням.
	`CREATE TABLE line_cards (
		course TEXT NOT NULL,
		line   TEXT NOT NULL,
		stage  INTEGER NOT NULL,           -- review.Stage: 0 перевод, 1 ситуация, 2 без подсказки
		due    INTEGER NOT NULL,
		failed INTEGER NOT NULL DEFAULT 0,
		fsrs   TEXT NOT NULL,
		PRIMARY KEY (course, line)
	);`,
}

type Store struct{ db *sql.DB }

type Progress struct {
	Line     string
	Finished bool
	suspicion.State
}

type Card struct {
	Word   string
	Failed bool
	FSRS   review.Card
}

// LineCard - карточка пройденной реплики.
type LineCard struct {
	ID string
	review.Line
}

type Answer struct {
	Course, Kind, Item, Text, Verdict string
	At                                time.Time
}

func Open(path string) (*Store, error) {
	db, err := sql.Open("sqlite3", path)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1) // пишет один процесс, так SQLite не отвечает "database is locked"
	if _, err := db.Exec(schema); err != nil {
		db.Close()
		return nil, err
	}
	if err := migrate(db); err != nil {
		db.Close()
		return nil, err
	}
	return &Store{db}, nil
}

func migrate(db *sql.DB) error {
	var done int
	if err := db.QueryRow(`PRAGMA user_version`).Scan(&done); err != nil {
		return err
	}
	for i := done; i < len(migrations); i++ {
		tx, err := db.Begin()
		if err != nil {
			return err
		}
		if _, err := tx.Exec(migrations[i] + fmt.Sprintf(`PRAGMA user_version = %d`, i+1)); err != nil {
			tx.Rollback()
			return fmt.Errorf("обновление базы %d: %w", i+1, err)
		}
		if err := tx.Commit(); err != nil {
			return err
		}
	}
	return nil
}

func (s *Store) Close() error { return s.db.Close() }

// Progress возвращает пустой Progress, если сцену ещё не начинали.
func (s *Store) Progress(course, scene string) (Progress, error) {
	var p Progress
	err := s.db.QueryRow(`SELECT line, finished, suspicion, failed, asking, asked, paused FROM progress
		WHERE course = ? AND scene = ?`, course, scene).
		Scan(&p.Line, &p.Finished, &p.Level, &p.Failed, &p.Asking, &p.Asked, &p.Paused)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return p, err
}

// SaveProgress сохраняет место в сцене и заводит карточки новых слов и реплик: либо всё, либо ничего.
// Уже знакомые не трогает, их расписание идёт своим чередом.
func (s *Store) SaveProgress(course, scene string, p Progress, words []string, lines []LineCard, now time.Time) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec(`INSERT INTO progress (course, scene, line, finished, suspicion, failed, asking, asked, paused)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT DO UPDATE SET line = excluded.line, finished = excluded.finished, suspicion = excluded.suspicion,
			failed = excluded.failed, asking = excluded.asking, asked = excluded.asked, paused = excluded.paused`,
		course, scene, p.Line, p.Finished, p.Level, p.Failed, p.Asking, p.Asked, p.Paused)
	if err != nil {
		return err
	}
	for _, w := range words {
		card, err := json.Marshal(review.New(now))
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`INSERT INTO cards (course, word, due, fsrs) VALUES (?, ?, ?, ?)
			ON CONFLICT DO NOTHING`, course, w, now.Unix(), card); err != nil {
			return err
		}
	}
	for _, l := range lines {
		card, err := json.Marshal(l.FSRS)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`INSERT INTO line_cards (course, line, stage, due, fsrs) VALUES (?, ?, ?, ?, ?)
			ON CONFLICT DO NOTHING`, course, l.ID, l.Stage, l.FSRS.Due.Unix(), card); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (s *Store) Restart(course, scene string) error {
	_, err := s.db.Exec(`DELETE FROM progress WHERE course = ? AND scene = ?`, course, scene)
	return err
}

func (s *Store) LogAnswer(a Answer) error {
	_, err := s.db.Exec(`INSERT INTO answers (course, kind, item, text, verdict, at) VALUES (?, ?, ?, ?, ?, ?)`,
		a.Course, a.Kind, a.Item, a.Text, a.Verdict, a.At.Unix())
	return err
}

// Known - слова курса, для которых уже есть карточки.
func (s *Store) Known(course string) (map[string]bool, error) {
	rows, err := s.db.Query(`SELECT word FROM cards WHERE course = ?`, course)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	known := map[string]bool{}
	for rows.Next() {
		var w string
		if err := rows.Scan(&w); err != nil {
			return nil, err
		}
		known[w] = true
	}
	return known, rows.Err()
}

// Due - слова курса, которые пора повторить, самые просроченные первыми.
func (s *Store) Due(course string, now time.Time) ([]Card, error) {
	rows, err := s.db.Query(`SELECT word, failed, fsrs FROM cards WHERE course = ? AND due <= ?
		ORDER BY due, rowid`, course, now.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var cards []Card
	for rows.Next() {
		var c Card
		var data []byte
		if err := rows.Scan(&c.Word, &c.Failed, &data); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(data, &c.FSRS); err != nil {
			return nil, err
		}
		cards = append(cards, c)
	}
	return cards, rows.Err()
}

func (s *Store) SaveCard(course string, c Card) error {
	data, err := json.Marshal(c.FSRS)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(`UPDATE cards SET due = ?, failed = ?, fsrs = ? WHERE course = ? AND word = ?`,
		c.FSRS.Due.Unix(), c.Failed, data, course, c.Word)
	return err
}

// DueLines - реплики курса, которые пора повторить, самые просроченные первыми.
func (s *Store) DueLines(course string, now time.Time) ([]LineCard, error) {
	rows, err := s.db.Query(`SELECT line, stage, failed, fsrs FROM line_cards WHERE course = ? AND due <= ?
		ORDER BY due, rowid`, course, now.Unix())
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var cards []LineCard
	for rows.Next() {
		var c LineCard
		var data []byte
		if err := rows.Scan(&c.ID, &c.Stage, &c.Failed, &data); err != nil {
			return nil, err
		}
		if err := json.Unmarshal(data, &c.FSRS); err != nil {
			return nil, err
		}
		cards = append(cards, c)
	}
	return cards, rows.Err()
}

func (s *Store) SaveLine(course string, c LineCard) error {
	data, err := json.Marshal(c.FSRS)
	if err != nil {
		return err
	}
	_, err = s.db.Exec(`UPDATE line_cards SET stage = ?, due = ?, failed = ?, fsrs = ? WHERE course = ? AND line = ?`,
		c.Stage, c.FSRS.Due.Unix(), c.Failed, data, course, c.ID)
	return err
}
