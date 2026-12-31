package review

import (
	"testing"
	"time"

	"zanur/internal/check"
)

var evening = time.Date(2027, 1, 1, 22, 0, 0, 0, time.UTC)

func TestNewLine(t *testing.T) {
	if s := NewLine(true, evening).Stage; s != Situation {
		t.Errorf("с первой попытки: %s", s.Name())
	}
	l := NewLine(false, evening)
	if l.Stage != Translation {
		t.Errorf("после ошибки: %s", l.Stage.Name())
	}
	if !l.FSRS.Due.After(evening) || l.FSRS.Due.After(evening.Add(10*time.Hour)) {
		t.Errorf("реплика должна вернуться утром, а вернётся %v", l.FSRS.Due)
	}
}

func TestStages(t *testing.T) {
	const reveal check.Verdict = "reveal"
	tests := []struct {
		name  string
		from  Stage
		steps []check.Verdict
		want  Stage
		done  bool // повторение закончено, карточка ушла на другой день
	}{
		{"верно поднимает", Translation, []check.Verdict{check.Correct}, Situation, true},
		{"до последней ступени", Situation, []check.Verdict{check.Correct}, Free, true},
		{"выше последней не поднимает", Free, []check.Verdict{check.Correct}, Free, true},
		{"опечатка не мешает", Situation, []check.Verdict{check.Typo, check.Correct}, Free, true},
		{"посреди повторения ступень не меняется", Situation, []check.Verdict{check.Wrong}, Situation, false},
		{"ошибся и исправился - на ступень ниже", Situation, []check.Verdict{check.Wrong, check.Correct}, Translation, true},
		{"две ошибки - всё равно на одну", Free, []check.Verdict{check.Trap, check.Foreign, check.Correct}, Situation, true},
		{"ниже первой не падает", Translation, []check.Verdict{check.Foreign, check.Correct}, Translation, true},
		{"показал ответ - на ступень ниже", Situation, []check.Verdict{reveal}, Translation, true},
		{"free: неузнанный ответ не ошибка", Free, []check.Verdict{check.Wrong, check.Correct}, Free, true},
		{"free: показать ответ можно без последствий", Free, []check.Verdict{check.Wrong, reveal}, Free, true},
		{"free: после ловушки последствия есть", Free, []check.Verdict{check.Trap, reveal}, Situation, true},
	}
	for _, tt := range tests {
		l := Line{Stage: tt.from, FSRS: New(evening)}
		for _, v := range tt.steps {
			if v == reveal {
				l = l.Revealed(evening)
			} else {
				l = l.Answered(v, evening)
			}
		}
		if done := l.FSRS.Due.After(evening); l.Stage != tt.want || done != tt.done || done && l.Failed {
			t.Errorf("%s: получили %s, закончено %v, ошибка %v", tt.name, l.Stage.Name(), done, l.Failed)
		}
	}
}

// «Показать ответ» на free не портит память о реплике: меняется только день.
func TestRevealOnFreeKeepsMemory(t *testing.T) {
	l := Line{Stage: Free, FSRS: Grade(New(evening), true, evening)}
	now := l.FSRS.Due
	got := l.Revealed(now)
	if got.FSRS.Stability != l.FSRS.Stability || got.FSRS.Lapses != l.FSRS.Lapses {
		t.Errorf("память изменилась: %+v", got.FSRS)
	}
	if !got.FSRS.Due.After(now) || got.FSRS.Due.After(now.AddDate(0, 0, 1)) {
		t.Errorf("вернётся %v", got.FSRS.Due)
	}
}
