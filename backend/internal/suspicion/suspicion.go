// Package suspicion считает, насколько персонаж подозревает героя.
// Чистые правила без базы и HTTP.
package suspicion

import (
	"slices"

	"zanur/internal/check"
)

const (
	FirstQuestion = 2 // раньше персонаж только удивляется, вопросов не задаёт
	Max           = 4 // шкала полная
	believed      = 1 // с таким подозрением в конце сцены герою ещё верят
	afterMax      = 2 // столько остаётся, если на полной шкале ответили на вопрос верно
)

// State хранится вместе с прогрессом сцены.
type State struct {
	Level  int
	Failed bool // на текущей реплике уже ошибались
	Asking int  // деление, на котором задан текущий лишний вопрос; 0 - идёт обычная реплика
	Asked  int  // самое высокое деление, на котором уже спрашивали в этом прохождении
	Paused bool // вопрос только что был: новый не задаём, пока не пройдена обычная реплика
}

// After - состояние после ответа. questions: на каких делениях у сцены есть лишние вопросы.
func (s State) After(v check.Verdict, questions []int) State {
	switch v {
	case check.Correct:
		if s.Asking != 0 {
			if s.Level == Max {
				s.Level = afterMax
			} else {
				s.Level--
			}
			return s.leave()
		}
		if !s.Failed {
			s.Level = max(s.Level-1, 0)
		}
		return s.leave()
	case check.Foreign, check.Trap:
		s.Failed = s.Failed || s.Asking == 0
		s.Level = min(s.Level+1, Max)
		if s.Asking == 0 && !s.Paused && s.Level > s.Asked && slices.Contains(questions, s.Level) {
			s.Asking, s.Asked = s.Level, s.Level
		}
	case check.Wrong:
		s.Failed = s.Failed || s.Asking == 0
	case check.Typo:
		// Промах по клавише никого не настораживает.
	}
	return s
}

// Believed - поверили ли герою, если сцена закончилась в этом состоянии.
func (s State) Believed() bool { return s.Level <= believed }

// Revealed - состояние после «Показать ответ». Шкала не меняется, история идёт дальше.
func (s State) Revealed() State { return s.leave() }

// leave - уходим с текущего вопроса или реплики.
func (s State) leave() State {
	if s.Asking != 0 {
		s.Asking, s.Paused = 0, true // Failed не трогаем: возвращаемся на ту же реплику
	} else {
		s.Failed, s.Paused = false, false
	}
	return s
}
