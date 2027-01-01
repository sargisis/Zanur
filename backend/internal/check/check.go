// Package check сравнивает ответ человека с правильными.
// Здесь нет ни базы, ни HTTP, ни знаний о конкретном языке: всё приходит из курса.
package check

import (
	"strings"
	"unicode"
)

type Verdict string

const (
	Correct Verdict = "correct"
	Foreign Verdict = "foreign" // слово из родного языка
	Trap    Verdict = "trap"    // слово изучаемого языка, но с другим смыслом или формой
	Typo    Verdict = "typo"
	Wrong   Verdict = "wrong"
)

// ForeignRules - признаки родного языка. Лежат в pack.json курса.
type ForeignRules struct {
	Letters     string            `json:"letters"`
	LettersHint string            `json:"lettersHint"`
	Words       map[string]string `json:"words"` // слово -> подсказка
}

type Result struct {
	Verdict Verdict `json:"verdict"`
	Word    string  `json:"word,omitempty"` // слово из ответа, на котором споткнулись
	Hint    string  `json:"hint,omitempty"`
}

// Words приводит текст к списку слов для сравнения: как Split, но в нижнем регистре.
func Words(text string) []string { return Split(strings.ToLower(text)) }

// Split делит текст на слова без пунктуации. Все виды апострофа считаются одним,
// знак ударения (U+0301) выбрасываем: он не часть слова.
func Split(text string) []string {
	text = strings.NewReplacer("’", "'", "ʼ", "'", "`", "'", "‘", "'", "\u0301", "").Replace(text)
	fields := strings.FieldsFunc(text, func(r rune) bool {
		return !unicode.IsLetter(r) && !unicode.IsDigit(r) && !unicode.IsMark(r) && r != '\'' && r != '-'
	})
	var words []string
	for _, f := range fields {
		if f = strings.Trim(f, "'-"); f != "" {
			words = append(words, f)
		}
	}
	return words
}

// isForeign говорит, выдаёт ли слово родной язык, и возвращает подсказку.
func (f ForeignRules) isForeign(word string) (string, bool) {
	if hint, ok := f.Words[word]; ok {
		return hint, true
	}
	if f.Letters != "" && strings.ContainsAny(word, f.Letters) {
		return f.LettersHint, true
	}
	return "", false
}

// Answer проверяет ответ. Порядок важен: ловушки идут раньше опечаток,
// потому что «неделю» и «неділю» отличаются одной буквой, но это разные слова.
func Answer(text string, accept []string, traps map[string]string, foreign ForeignRules) Result {
	got := Words(text)
	for _, a := range accept {
		if equal(got, Words(a)) {
			return Result{Verdict: Correct}
		}
	}

	// Слово из родного языка важнее ловушки: оно поднимает подозрение.
	for _, w := range got {
		if hint, ok := foreign.isForeign(w); ok {
			if own, ok := traps[w]; ok {
				hint = own // подсказка реплики точнее общей
			}
			return Result{Foreign, w, hint}
		}
	}
	for _, w := range got {
		if hint, ok := traps[w]; ok {
			return Result{Trap, w, hint}
		}
	}

	for _, a := range accept {
		if w, ok := typo(got, Words(a)); ok {
			return Result{Verdict: Typo, Word: w}
		}
	}
	return Result{Verdict: Wrong}
}

func equal(a, b []string) bool {
	return strings.Join(a, " ") == strings.Join(b, " ")
}

// typo: слова те же, но ровно в одном из них одна лишняя, пропущенная,
// неверная или переставленная буква. Слова короче 4 букв не прощаем.
func typo(got, want []string) (string, bool) {
	if len(got) != len(want) {
		return "", false
	}
	bad := ""
	for i := range got {
		if got[i] == want[i] {
			continue
		}
		if bad != "" || len([]rune(want[i])) < 4 || !oneEdit([]rune(got[i]), []rune(want[i])) {
			return "", false
		}
		bad = got[i]
	}
	return bad, bad != ""
}

func oneEdit(a, b []rune) bool {
	if len(a) > len(b) {
		a, b = b, a
	}
	if len(b)-len(a) > 1 {
		return false
	}
	i := 0
	for i < len(a) && a[i] == b[i] {
		i++
	}
	if len(a) != len(b) {
		return string(a[i:]) == string(b[i+1:])
	}
	if i == len(a) || string(a[i+1:]) == string(b[i+1:]) {
		return true
	}
	return i+1 < len(a) && a[i] == b[i+1] && a[i+1] == b[i] && string(a[i+2:]) == string(b[i+2:])
}
