package check

import "testing"

var foreign = ForeignRules{
	Letters: "ыэъё", LettersHint: "буквы",
	Words: map[string]string{"неделю": "общая", "спасибо": "дякую"},
}

func TestAnswer(t *testing.T) {
	accept := []string{"Один тиждень", "Тиждень"}
	traps := map[string]string{"неделю": "реплика", "неділю": "воскресенье"}
	tests := []struct {
		text    string
		verdict Verdict
		word    string
		hint    string
	}{
		{"Один тиждень", Correct, "", ""},
		{"  тиждень!! ", Correct, "", ""},
		{"один неделю", Foreign, "неделю", "реплика"},
		{"спасибо", Foreign, "спасибо", "дякую"},
		{"один рыба", Foreign, "рыба", "буквы"},
		{"один неділю", Trap, "неділю", "воскресенье"},
		{"неділю неделю", Foreign, "неделю", "реплика"},
		{"один тижден", Typo, "тижден", ""},
		{"один тиджень", Typo, "тиджень", ""},
		{"адин тижден", Wrong, "", ""},
		{"рік", Wrong, "", ""},
		{"", Wrong, "", ""},
	}
	for _, tt := range tests {
		got := Answer(tt.text, accept, traps, foreign)
		if want := (Result{tt.verdict, tt.word, tt.hint}); got != want {
			t.Errorf("%q: получили %+v, ждали %+v", tt.text, got, want)
		}
	}
}

// Ловушка в одной букве от верного ответа - всё равно ловушка, а не опечатка.
func TestTrapBeforeTypo(t *testing.T) {
	got := Answer("неділю", []string{"неділя"}, map[string]string{"неділю": "форма"}, ForeignRules{})
	if got.Verdict != Trap {
		t.Errorf("получили %q", got.Verdict)
	}
}

func TestShortWordsAreNotTypos(t *testing.T) {
	if got := Answer("на", []string{"ні"}, nil, ForeignRules{}); got.Verdict != Wrong {
		t.Errorf("получили %q", got.Verdict)
	}
}

func TestApostrophes(t *testing.T) {
	for _, s := range []string{"моє ім'я", "Моє ім’я.", "моє імʼя", "моє ім`я"} {
		if got := Answer(s, []string{"Моє ім'я"}, nil, foreign); got.Verdict != Correct {
			t.Errorf("%q: получили %q", s, got.Verdict)
		}
	}
}

// Знак ударения не делает слово другим ни в ответе, ни в самом курсе.
func TestStressMark(t *testing.T) {
	const stressed = "ти\u0301ждень"
	for _, pair := range [][2]string{{stressed, "тиждень"}, {"тиждень", stressed}} {
		if got := Answer(pair[0], []string{pair[1]}, nil, foreign); got.Verdict != Correct {
			t.Errorf("%q: получили %q", pair[0], got.Verdict)
		}
	}
}
