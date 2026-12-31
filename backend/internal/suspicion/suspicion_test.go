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
		{"на 2 первый вопрос", State{Level: 1}, []check.Verdict{check.Foreign},
			State{Level: 2, Failed: true, Asking: 2, Asked: 2}},
		{"на 3 второй", State{Level: 2, Asked: 2}, []check.Verdict{check.Trap},
			State{Level: 3, Failed: true, Asking: 3, Asked: 3}},
		{"на 4 третий", State{Level: 3, Asked: 3}, []check.Verdict{check.Foreign},
			State{Level: 4, Failed: true, Asking: 4, Asked: 4}},
		{"ошибка на вопросе поднимает шкалу, но не меняет вопрос", State{Level: 2, Asking: 2, Asked: 2},
			[]check.Verdict{check.Foreign, check.Wrong}, State{Level: 3, Asking: 2, Asked: 2}},
		{"выше 4 не поднимается", State{Level: 4, Asking: 4, Asked: 4},
			[]check.Verdict{check.Foreign}, State{Level: 4, Asking: 4, Asked: 4}},
		{"верный ответ на вопрос снижает на 1", State{Level: 3, Failed: true, Asking: 3, Asked: 3},
			[]check.Verdict{check.Wrong, check.Correct}, State{Level: 2, Failed: true, Asked: 3, Paused: true}},
		{"на полной шкале снижает до 2", State{Level: 4, Failed: true, Asking: 4, Asked: 4},
			[]check.Verdict{check.Correct}, State{Level: 2, Failed: true, Asked: 4, Paused: true}},
		{"сразу после вопроса новый не задают", State{Level: 2, Failed: true, Asked: 2, Paused: true},
			[]check.Verdict{check.Trap}, State{Level: 3, Failed: true, Asked: 2, Paused: true}},
		{"после обычной реплики снова можно", State{Level: 2, Failed: true, Asked: 2, Paused: true},
			[]check.Verdict{check.Correct, check.Trap}, State{Level: 3, Failed: true, Asking: 3, Asked: 3}},
		{"второй раз не спрашивают", State{Level: 1, Asked: 4}, []check.Verdict{check.Trap, check.Trap, check.Trap},
			State{Level: 4, Failed: true, Asked: 4}},
	}
	for _, tt := range tests {
		got := tt.from
		for _, v := range tt.verdicts {
			got = got.After(v, []int{2, 3, 4})
		}
		if got != tt.want {
			t.Errorf("%s: получили %+v, ждали %+v", tt.name, got, tt.want)
		}
	}
}

func TestSceneWithoutPressure(t *testing.T) {
	if got := (State{Level: 3}).After(check.Foreign, nil); got.Asking != 0 || got.Level != 4 {
		t.Errorf("получили %+v", got)
	}
}

func TestRevealed(t *testing.T) {
	if got := (State{Level: 3, Failed: true}).Revealed(); got != (State{Level: 3}) {
		t.Errorf("реплика: %+v", got)
	}
	from := State{Level: 4, Failed: true, Asking: 4, Asked: 4}
	if got := from.Revealed(); got != (State{Level: 4, Failed: true, Asked: 4, Paused: true}) {
		t.Errorf("лишний вопрос: %+v", got)
	}
}
