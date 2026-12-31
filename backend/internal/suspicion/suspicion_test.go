package suspicion

import (
	"testing"

	"zanur/internal/check"
)

func TestAfter(t *testing.T) {
	tests := []struct {
		name     string
		from     State
		verdicts []check.Verdict
		want     State
	}{
		{"родной язык поднимает", State{}, []check.Verdict{check.Foreign}, State{Level: 1, Failed: true}},
		{"ловушка поднимает", State{}, []check.Verdict{check.Trap}, State{Level: 1, Failed: true}},
		{"опечатка ничего не меняет", State{Level: 2}, []check.Verdict{check.Typo}, State{Level: 2}},
		{"неверный ответ шкалу не трогает", State{Level: 2}, []check.Verdict{check.Wrong}, State{Level: 2, Failed: true}},
		{"верно с первой попытки снижает", State{Level: 2}, []check.Verdict{check.Correct}, State{Level: 1}},
		{"верно после опечатки снижает", State{Level: 2}, []check.Verdict{check.Typo, check.Correct}, State{Level: 1}},
		{"верно после ошибки не снижает", State{Level: 2}, []check.Verdict{check.Wrong, check.Correct}, State{Level: 2}},
		{"на следующей реплике попытка снова первая", State{Level: 2},
			[]check.Verdict{check.Wrong, check.Correct, check.Correct}, State{Level: 1}},
		{"ниже нуля не падает", State{}, []check.Verdict{check.Correct}, State{}},
		{"на полной шкале лишний вопрос", State{Level: 3}, []check.Verdict{check.Foreign},
			State{Level: 4, Failed: true, Asking: true, Asked: true}},
		{"ошибки на лишнем вопросе не поднимают выше", State{Level: 4, Asking: true, Asked: true},
			[]check.Verdict{check.Foreign, check.Wrong}, State{Level: 4, Asking: true, Asked: true}},
		{"верный ответ на лишний вопрос", State{Level: 4, Failed: true, Asking: true, Asked: true},
			[]check.Verdict{check.Wrong, check.Correct}, State{Level: 2, Failed: true, Asked: true}},
		{"второй раз не спрашивают", State{Level: 3, Asked: true}, []check.Verdict{check.Trap, check.Trap},
			State{Level: 4, Failed: true, Asked: true}},
	}
	for _, tt := range tests {
		got := tt.from
		for _, v := range tt.verdicts {
			got = got.After(v, true)
		}
		if got != tt.want {
			t.Errorf("%s: получили %+v, ждали %+v", tt.name, got, tt.want)
		}
	}
}

func TestSceneWithoutPressure(t *testing.T) {
	if got := (State{Level: 3}).After(check.Foreign, false); got.Asking || got.Level != 4 {
		t.Errorf("получили %+v", got)
	}
}

func TestRevealed(t *testing.T) {
	if got := (State{Level: 3, Failed: true}).Revealed(); got != (State{Level: 3}) {
		t.Errorf("реплика: %+v", got)
	}
	from := State{Level: 4, Failed: true, Asking: true, Asked: true}
	if got := from.Revealed(); got != (State{Level: 4, Failed: true, Asked: true}) {
		t.Errorf("лишний вопрос: %+v", got)
	}
}
