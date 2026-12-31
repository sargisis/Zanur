package review

import (
	"testing"
	"time"
)

func TestGrade(t *testing.T) {
	now := time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)
	c := New(now)
	if c.Due.After(now) {
		t.Error("новое слово должно быть доступно сразу")
	}
	good, again := Grade(c, true, now), Grade(c, false, now)
	if !again.Due.After(now) {
		t.Error("забытое слово не должно вернуться в ту же минуту")
	}
	if !good.Due.After(again.Due) {
		t.Errorf("забытое вернётся %v, а знакомое %v", again.Due, good.Due)
	}
	if next := Grade(good, true, good.Due); next.Due.Sub(good.Due) <= good.Due.Sub(now) {
		t.Error("интервал должен расти")
	}
}
