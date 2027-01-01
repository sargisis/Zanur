package store

import (
	"database/sql"
	"errors"
	"time"
)

// ErrEmailTaken - такая почта уже зарегистрирована.
var ErrEmailTaken = errors.New("почта занята")

type User struct {
	ID       int64
	Email    string
	Password string // хеш bcrypt
	Created  time.Time
}

// AddUser заводит аккаунт. Почту передавай уже в нижнем регистре.
func (s *Store) AddUser(email, password string, now time.Time) (User, error) {
	res, err := s.db.Exec(`INSERT INTO users (email, password, created) VALUES (?, ?, ?) ON CONFLICT DO NOTHING`,
		email, password, now.Unix())
	if err != nil {
		return User{}, err
	}
	if n, err := res.RowsAffected(); err != nil {
		return User{}, err
	} else if n == 0 {
		return User{}, ErrEmailTaken
	}
	id, err := res.LastInsertId()
	return User{id, email, password, now}, err
}

// DeleteUser стирает человека и всё, что о нём записано: либо всё сразу, либо ничего.
// Новая таблица с user_id должна попасть сюда, за этим следит TestDeleteUser.
func (s *Store) DeleteUser(id int64) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	for _, query := range []string{
		`DELETE FROM sessions WHERE user_id = ?`,
		`DELETE FROM progress WHERE user_id = ?`,
		`DELETE FROM cards WHERE user_id = ?`,
		`DELETE FROM line_cards WHERE user_id = ?`,
		`DELETE FROM answers WHERE user_id = ?`,
		`DELETE FROM forms WHERE user_id = ?`,
		`DELETE FROM users WHERE id = ?`,
	} {
		if _, err := tx.Exec(query, id); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// UserByEmail возвращает пустого User, если такого нет.
func (s *Store) UserByEmail(email string) (User, error) {
	var u User
	var created int64
	err := s.db.QueryRow(`SELECT id, email, password, created FROM users WHERE email = ?`, email).Scan(&u.ID, &u.Email, &u.Password, &created)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	u.Created = time.Unix(created, 0)
	return u, err
}

// AddSession запоминает вход и заодно убирает просроченные.
func (s *Store) AddSession(token string, user int64, expires, now time.Time) error {
	if _, err := s.db.Exec(`DELETE FROM sessions WHERE expires <= ?`, now.Unix()); err != nil {
		return err
	}
	_, err := s.db.Exec(`INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)`, token, user, expires.Unix())
	return err
}

// Session возвращает пустого User, если такой сессии нет или она кончилась.
func (s *Store) Session(token string, now time.Time) (User, time.Time, error) {
	var u User
	var created, expires int64
	err := s.db.QueryRow(`SELECT u.id, u.email, u.password, u.created, s.expires FROM sessions s JOIN users u ON u.id = s.user_id
		WHERE s.token = ? AND s.expires > ?`, token, now.Unix()).Scan(&u.ID, &u.Email, &u.Password, &created, &expires)
	if errors.Is(err, sql.ErrNoRows) {
		err = nil
	}
	u.Created = time.Unix(created, 0)
	return u, time.Unix(expires, 0), err
}

func (s *Store) ExtendSession(token string, expires time.Time) error {
	_, err := s.db.Exec(`UPDATE sessions SET expires = ? WHERE token = ?`, expires.Unix(), token)
	return err
}

func (s *Store) DeleteSession(token string) error {
	_, err := s.db.Exec(`DELETE FROM sessions WHERE token = ?`, token)
	return err
}
