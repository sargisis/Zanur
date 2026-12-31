// Package suspicion считает, насколько персонаж подозревает героя.
// Чистые правила без базы и HTTP.
package suspicion

import "zanur/internal/check"

const (
	Max   = 4 // шкала полная, персонаж задаёт лишний вопрос
	after = 2 // столько остаётся, если на лишний вопрос ответили верно
)

// State хранится вместе с прогрессом сцены.
type State struct {
	Level  int
	Failed bool // на текущей реплике уже ошибались
	Asking bool // сейчас идёт лишний вопрос, а не обычная реплика
	Asked  bool // лишний вопрос в этом прохождении уже был
}

// After - состояние после ответа. hasPressure: есть ли у сцены лишний вопрос.
func (s State) After(v check.Verdict, hasPressure bool) State {
	switch v {
	case check.Correct:
		if s.Asking {
			s.Asking = false // Failed не трогаем: возвращаемся на ту же реплику
			s.Level = after
			return s
		}
		if !s.Failed {
			s.Level = max(s.Level-1, 0)
		}
		s.Failed = false
	case check.Foreign, check.Trap:
		s.Failed = s.Failed || !s.Asking
		s.Level = min(s.Level+1, Max)
		if s.Level == Max && hasPressure && !s.Asked {
			s.Asking, s.Asked = true, true
		}
	case check.Wrong:
		s.Failed = s.Failed || !s.Asking
	case check.Typo:
		// Промах по клавише никого не настораживает.
	}
	return s
}

// Revealed - состояние после «Показать ответ». Шкала не меняется, история идёт дальше.
func (s State) Revealed() State {
	if s.Asking {
		s.Asking = false
	} else {
		s.Failed = false
	}
	return s
}
