package review

import (
	"time"

	"zanur/internal/check"
)

// Stage - сколько подсказки получает человек, когда повторяет реплику.
type Stage int

const (
	Translation Stage = iota // готовая фраза на родном языке
	Situation                // только ситуация
	Free                     // только реплика персонажа
)

// Name - имя ступени для браузера и таблицы ответов.
func (s Stage) Name() string { return [...]string{"translation", "situation", "free"}[s] }

// Line - карточка пройденной реплики.
type Line struct {
	Stage  Stage
	Failed bool // уже ошибся в текущем повторении
	FSRS   Card
}

// NewLine - карточка реплики, которую только что прошли в сцене. Вернётся на следующий день.
// firstTry: ответил сам и без ошибок, готовая фраза ему уже не нужна.
func NewLine(firstTry bool, now time.Time) Line {
	l := Line{FSRS: New(tomorrow(now))}
	if firstTry {
		l.Stage = Situation
	}
	return l
}

// Answered - карточка после ответа. Ступень меняется, только когда повторение закончено верным ответом.
func (l Line) Answered(v check.Verdict, now time.Time) Line {
	switch v {
	case check.Correct:
		return l.finish(!l.Failed, now)
	case check.Foreign, check.Trap:
		l.Failed = true
	case check.Wrong:
		// Без подсказки можно ответить верно, но не так, как записано у нас. Это не ошибка.
		if l.Stage != Free {
			l.Failed = true
		}
	case check.Typo:
		// Фразу вспомнил, просто промахнулся по клавише.
	}
	return l
}

// Revealed - карточка после «Показать ответ». На последней ступени это не ошибка:
// ступень и расписание остаются прежними, реплика просто вернётся завтра.
func (l Line) Revealed(now time.Time) Line {
	if l.Stage == Free && !l.Failed {
		l.FSRS.Due = tomorrow(now)
		return l
	}
	return l.finish(false, now)
}

func (l Line) finish(remembered bool, now time.Time) Line {
	l.FSRS = Grade(l.FSRS, remembered, now)
	l.Failed = false
	if remembered {
		l.Stage = min(l.Stage+1, Free)
	} else {
		l.Stage = max(l.Stage-1, Translation)
	}
	return l
}

// tomorrow - начало следующего дня: вечером прошёл сцену, утром уже можно повторить.
func tomorrow(now time.Time) time.Time {
	y, m, d := now.Date()
	return time.Date(y, m, d+1, 0, 0, 0, 0, now.Location())
}
