// Package store хранит пользователей и их прогресс в SQLite. Прогресс свой у каждого человека и курса.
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
	// Аккаунты. Прогресс, накопленный до них, получает user_id = 1 и достаётся первому, кто зарегистрируется.
	// AUTOINCREMENT не выдаёт номер второй раз, поэтому чужой прогресс никому не перейдёт.
	`CREATE TABLE users (
		id       INTEGER PRIMARY KEY AUTOINCREMENT,
		email    TEXT NOT NULL UNIQUE,     -- в нижнем регистре
		password TEXT NOT NULL,            -- хеш bcrypt
		created  INTEGER NOT NULL
	);
	CREATE TABLE sessions (
		token   TEXT PRIMARY KEY,          -- хеш токена, сам токен есть только в cookie
		user_id INTEGER NOT NULL,
		expires INTEGER NOT NULL
	);
	ALTER TABLE progress RENAME TO old_progress;
	CREATE TABLE progress (
		user_id   INTEGER NOT NULL,
		course    TEXT NOT NULL,
		scene     TEXT NOT NULL,
		line      TEXT NOT NULL,
		finished  INTEGER NOT NULL DEFAULT 0,
		suspicion INTEGER NOT NULL DEFAULT 0,
		failed    INTEGER NOT NULL DEFAULT 0,
		asking    INTEGER NOT NULL DEFAULT 0,
		asked     INTEGER NOT NULL DEFAULT 0,
		paused    INTEGER NOT NULL DEFAULT 0,
		PRIMARY KEY (user_id, course, scene)
	);
	INSERT INTO progress SELECT 1, course, scene, line, finished, suspicion, failed, asking, asked, paused
		FROM old_progress ORDER BY rowid;
	DROP TABLE old_progress;
	ALTER TABLE cards RENAME TO old_cards;
	CREATE TABLE cards (
		user_id INTEGER NOT NULL,
		course  TEXT NOT NULL,
		word    TEXT NOT NULL,
		due     INTEGER NOT NULL,
		failed  INTEGER NOT NULL DEFAULT 0,
		fsrs    TEXT NOT NULL,
		PRIMARY KEY (user_id, course, word)
	);
	INSERT INTO cards SELECT 1, course, word, due, failed, fsrs FROM old_cards ORDER BY rowid;
	DROP TABLE old_cards;
	ALTER TABLE line_cards RENAME TO old_line_cards;
	CREATE TABLE line_cards (
		user_id INTEGER NOT NULL,
		course  TEXT NOT NULL,
		line    TEXT NOT NULL,
		stage   INTEGER NOT NULL,
		due     INTEGER NOT NULL,
		failed  INTEGER NOT NULL DEFAULT 0,
		fsrs    TEXT NOT NULL,
		PRIMARY KEY (user_id, course, line)
	);
	INSERT INTO line_cards SELECT 1, course, line, stage, due, failed, fsrs FROM old_line_cards ORDER BY rowid;
	DROP TABLE old_line_cards;
	ALTER TABLE answers ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;`,
	// Просроченные сессии убираются при каждом входе. Без индекса для этого читалась бы вся таблица.
	// IF NOT EXISTS: в базах, созданных коммитом 1575634, он уже есть.
	`CREATE INDEX IF NOT EXISTS sessions_expires ON sessions (expires);`,
	// Как о человеке говорить: «он» или «она». Строки нет - ещё не выбирал.
	`CREATE TABLE forms (
		user_id INTEGER NOT NULL,
		course  TEXT NOT NULL,
		form    TEXT NOT NULL,             -- id формы из pack.json
		PRIMARY KEY (user_id, course)
	);`,
}

type Store struct{ db *sql.DB }

// Learner - прогресс одного человека. Все запросы к прогрессу идут через него,
// поэтому забыть про user_id и показать чужое нельзя.
type Learner struct {
	db   *sql.DB
	user int64
}

func (s *Store) Learner(user int64) *Learner { return &Learner{s.db, user} }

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
func (l *Learner) Progress(course, scene string) (Progress, error) {
	var p Progress
	err := l.db.QueryRow(`SELECT line, finished, suspicion, failed, asking, asked, paused FROM progress
		WHERE user_id = ? AND course = ? AND scene = ?`, l.user, course, scene).
		Scan(&p.Line, &p.Finished, &p.Level, &p.Failed, &p.Asking, &p.Asked, &p.Paused)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return p, err
}

// SaveProgress сохраняет место в сцене и заводит карточки новых слов и реплик: либо всё, либо ничего.
// Уже знакомые не трогает, их расписание идёт своим чередом.
func (l *Learner) SaveProgress(course, scene string, p Progress, words []string, lines []LineCard, now time.Time) error {
	tx, err := l.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	_, err = tx.Exec(`INSERT INTO progress (user_id, course, scene, line, finished, suspicion, failed, asking, asked, paused)
		VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
		ON CONFLICT DO UPDATE SET line = excluded.line, finished = excluded.finished, suspicion = excluded.suspicion,
			failed = excluded.failed, asking = excluded.asking, asked = excluded.asked, paused = excluded.paused`,
		l.user, course, scene, p.Line, p.Finished, p.Level, p.Failed, p.Asking, p.Asked, p.Paused)
	if err != nil {
		return err
	}
	for _, w := range words {
		card, err := json.Marshal(review.New(now))
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`INSERT INTO cards (user_id, course, word, due, fsrs) VALUES (?, ?, ?, ?, ?)
			ON CONFLICT DO NOTHING`, l.user, course, w, now.Unix(), card); err != nil {
			return err
		}
	}
	for _, c := range lines {
		card, err := json.Marshal(c.FSRS)
		if err != nil {
			return err
		}
		if _, err := tx.Exec(`INSERT INTO line_cards (user_id, course, line, stage, due, fsrs) VALUES (?, ?, ?, ?, ?, ?)
			ON CONFLICT DO NOTHING`, l.user, course, c.ID, c.Stage, c.FSRS.Due.Unix(), card); err != nil {
			return err
		}
	}
	return tx.Commit()
}

func (l *Learner) Restart(course, scene string) error {
	_, err := l.db.Exec(`DELETE FROM progress WHERE user_id = ? AND course = ? AND scene = ?`, l.user, course, scene)
	return err
}

func (l *Learner) LogAnswer(a Answer) error {
	_, err := l.db.Exec(`INSERT INTO answers (user_id, course, kind, item, text, verdict, at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
		l.user, a.Course, a.Kind, a.Item, a.Text, a.Verdict, a.At.Unix())
	return err
}

// Form - как о человеке говорить в этом курсе. Пусто - ещё не выбирал.
func (l *Learner) Form(course string) (string, error) {
	var form string
	err := l.db.QueryRow(`SELECT form FROM forms WHERE user_id = ? AND course = ?`, l.user, course).Scan(&form)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return form, err
}

func (l *Learner) SaveForm(course, form string) error {
	_, err := l.db.Exec(`INSERT INTO forms (user_id, course, form) VALUES (?, ?, ?)
		ON CONFLICT DO UPDATE SET form = excluded.form`, l.user, course, form)
	return err
}

// LastCorrect - последний верный ответ на реплику, как его написал человек. Пусто - верного не было.
func (l *Learner) LastCorrect(course, line string) (string, error) {
	var text string
	err := l.db.QueryRow(`SELECT text FROM answers WHERE user_id = ? AND course = ? AND item = ? AND verdict = 'correct'
		ORDER BY rowid DESC LIMIT 1`, l.user, course, line).Scan(&text)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	return text, err
}

// Known - слова курса, для которых уже есть карточки.
func (l *Learner) Known(course string) (map[string]bool, error) {
	rows, err := l.db.Query(`SELECT word FROM cards WHERE user_id = ? AND course = ?`, l.user, course)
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

// NextDue - когда вернётся ближайшая карточка курса. Нулевое время - карточек впереди нет.
func (l *Learner) NextDue(course string, now time.Time) (time.Time, error) {
	var due sql.NullInt64
	err := l.db.QueryRow(`SELECT MIN(due) FROM (
		SELECT due FROM cards WHERE user_id = ? AND course = ? AND due > ?
		UNION ALL
		SELECT due FROM line_cards WHERE user_id = ? AND course = ? AND due > ?)`,
		l.user, course, now.Unix(), l.user, course, now.Unix()).Scan(&due)
	if err != nil || !due.Valid {
		return time.Time{}, err
	}
	return time.Unix(due.Int64, 0), nil
}

// Passed - реплики курса, которые человек хоть раз прошёл. «Пройти ещё раз» их не стирает.
func (l *Learner) Passed(course string) (map[string]bool, error) {
	rows, err := l.db.Query(`SELECT line FROM line_cards WHERE user_id = ? AND course = ?`, l.user, course)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	passed := map[string]bool{}
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		passed[id] = true
	}
	return passed, rows.Err()
}

// Due - слова курса, которые пора повторить, самые просроченные первыми.
func (l *Learner) Due(course string, now time.Time) ([]Card, error) {
	return l.cards(`AND due <= ? ORDER BY due, rowid`, course, now.Unix())
}

// Cards - все слова курса, которые человек уже встретил, в порядке встречи.
func (l *Learner) Cards(course string) ([]Card, error) {
	return l.cards(`ORDER BY rowid`, course)
}

// rest - только наш текст, значения идут через ?.
func (l *Learner) cards(rest string, args ...any) ([]Card, error) {
	rows, err := l.db.Query(`SELECT word, failed, fsrs FROM cards WHERE user_id = ? AND course = ? `+rest,
		append([]any{l.user}, args...)...)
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

func (l *Learner) SaveCard(course string, c Card) error {
	data, err := json.Marshal(c.FSRS)
	if err != nil {
		return err
	}
	_, err = l.db.Exec(`UPDATE cards SET due = ?, failed = ?, fsrs = ? WHERE user_id = ? AND course = ? AND word = ?`,
		c.FSRS.Due.Unix(), c.Failed, data, l.user, course, c.Word)
	return err
}

// DueLines - реплики курса, которые пора повторить, самые просроченные первыми.
func (l *Learner) DueLines(course string, now time.Time) ([]LineCard, error) {
	rows, err := l.db.Query(`SELECT line, stage, failed, fsrs FROM line_cards WHERE user_id = ? AND course = ? AND due <= ?
		ORDER BY due, rowid`, l.user, course, now.Unix())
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

func (l *Learner) SaveLine(course string, c LineCard) error {
	data, err := json.Marshal(c.FSRS)
	if err != nil {
		return err
	}
	_, err = l.db.Exec(`UPDATE line_cards SET stage = ?, due = ?, failed = ?, fsrs = ? WHERE user_id = ? AND course = ? AND line = ?`,
		c.Stage, c.FSRS.Due.Unix(), c.Failed, data, l.user, course, c.ID)
	return err
}
