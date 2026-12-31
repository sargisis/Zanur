// Package review решает, когда вернуть слово. Считает алгоритм FSRS.
package review

import (
	"time"

	"github.com/open-spaced-repetition/go-fsrs/v3"
)

type Card = fsrs.Card

var scheduler = func() *fsrs.FSRS {
	p := fsrs.DefaultParam()
	p.EnableShortTerm = false // интервалы в днях, без шагов по несколько минут
	return fsrs.NewFSRS(p)
}()

// New - карточка нового слова. Повторить её можно сразу после сцены.
func New(now time.Time) Card {
	c := fsrs.NewCard()
	c.Due = now
	return c
}

// Grade переносит карточку. remembered - вспомнил сам, с первой попытки.
func Grade(c Card, remembered bool, now time.Time) Card {
	rating := fsrs.Again
	if remembered {
		rating = fsrs.Good
	}
	return scheduler.Next(c, now, rating).Card
}
