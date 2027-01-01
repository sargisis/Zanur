package story

import (
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"zanur/internal/check"
)

func TestRealContent(t *testing.T) {
	courses, err := LoadAll("../../content")
	if err != nil {
		t.Fatal(err)
	}
	for _, c := range courses {
		t.Logf("%s: сцен %d, слов %d", c.ID, len(c.Scenes), len(c.Words))
	}
}

const pack = `{"id":"xx-yy","target":"xx","native":"yy","name":"N","about":"A","hero":{"name":"HN","job":"HJ","city":"HC","portrait":"face"},"soon":[{"id":"s1","title":"ST","map":{"x":30,"y":40}}],"chapters":[{"title":"CT","map":{"x":50,"y":60},"scenes":["s0","s1"]}],
"foreign":{"letters":"q","lettersHint":"h","words":{}},
"words":{"w":{"text":"foo","translation":"bar"}},"sounds":[{"letter":"f","hint":"SH","words":["foo"]}],"scenes":["s0"]}`

const scene = `{"id":"s0","title":"T","image":"pic","teaser":"TS","map":{"x":10,"y":20},"intro":"I","ending":"E","believed":{"npc":"BN","npcTranslation":"BT"},"skills":"SK","practice":"PR","lines":[
{"id":"a","speaker":"S","npc":"N","npcTranslation":"NT","task":"T","situation":"SF","accept":["foo"],"traps":{"boo":"h","moo":"m"},"reactions":{"boo":{"npc":"R","npcTranslation":"RT"}},"words":["w"],"extraTiles":["boo"],"next":"b"},
{"id":"b","speaker":"S","npc":"N","npcTranslation":"NT","task":"T","situation":"SB","accept":["bar"],"traps":{},"words":[],"extraTiles":["zoo"],"next":""}],
"pressure":[{"level":2,"id":"p","speaker":"S","npc":"PN","npcTranslation":"NT","task":"T","accept":["baz"],"traps":{},"words":[],"extraTiles":["zoo"],"next":""},
{"level":4,"id":"p4","speaker":"S","npc":"N","npcTranslation":"NT","task":"T","accept":["baz"],"traps":{},"words":[],"extraTiles":["zoo"],"next":""}]}`

func TestValidate(t *testing.T) {
	tests := []struct{ name, old, new, want string }{
		{"всё верно", "", "", ""},
		{"id не совпал с папкой", `"xx-yy"`, `"zz"`, "папка называется"},
		{"неизвестное поле", `"speaker"`, `"speeker"`, "unknown field"},
		{"неизвестное слово", `"words":["w"]`, `"words":["v"]`, "нет в pack.json"},
		{"ловушка с большой буквы", `"boo"`, `"Boo"`, "в нижнем регистре"},
		{"ловушка в верном ответе", `"boo"`, `"foo"`, "помечено как trap"},
		{"чужая буква в верном ответе", `["bar"]`, `["qar"]`, "помечено как foreign"},
		{"next в никуда", `"next":"b"`, `"next":"c"`, "next ведёт"},
		{"петля", `"next":""`, `"next":"a"`, "next ведёт"},
		{"недостижимая реплика", `"next":"b"`, `"next":""`, "нельзя дойти"},
		{"нет перевода", `"translation":"bar"`, `"translation":""`, "пустое поле translation"},
		{"голос с путём", `"about":"A"`, `"about":"A","voice":"../m.bin"`, "voice"},
		{"форма слова дважды", `"boo":"h","moo":"m"`, `"boo, zoo":"h","moo, zoo":"m"`, "\"zoo\" указано дважды"},
		{"форма ловушки в верном ответе", `"boo":"h"`, `"boo, foo":"h"`, "помечено как trap"},
		{"пустая форма", `"boo":"h"`, `"boo, ":"h"`, "одним словом"},
		{"рисунок с путём", `"pic"`, `"../pic.svg"`, "без пути"},
		{"нет рисунка", `"pic"`, `""`, "без пути"},
		{"нет лишних плиток", `["zoo"]`, `[]`, "нет лишних плиток"},
		{"плитка из двух слов", `["zoo"]`, `["zoo loo"]`, "одним словом"},
		{"плитка дважды", `["zoo"]`, `["zoo","Zoo"]`, "повторяется"},
		{"плитка из ответа", `["zoo"]`, `["Bar"]`, "уже есть в ответе"},
		{"реакция не на ловушку", `"reactions":{"boo"`, `"reactions":{"zoo"`, "такой ловушки"},
		{"реакция без перевода", `"RT"`, `""`, "пустое поле npcTranslation"},
		{"лишний вопрос без реплики", `"PN"`, `""`, "пустое поле npc"},
		{"id лишнего вопроса занят", `"id":"p"`, `"id":"a"`, "уже занят"},
		{"id двух вопросов совпал", `"id":"p4"`, `"id":"p"`, "уже занят"},
		{"вопрос слишком рано", `"level":2`, `"level":1`, "нужен от 2 до 4"},
		{"вопрос выше шкалы", `"level":4`, `"level":5`, "нужен от 2 до 4"},
		{"два вопроса на делении", `"level":4`, `"level":2`, "два вопроса"},
		{"лишний вопрос с next", `"accept":["baz"],"traps":{},"words":[],"extraTiles":["zoo"],"next":""`, `"accept":["baz"],"traps":{},"words":[],"extraTiles":["zoo"],"next":"b"`, "не бывает next"},
		{"нет ситуации", `"SF"`, `" "`, "пустое поле situation"},
		{"в ситуации готовая фраза", `"task":"T","situation":"SF"`, `"task":"Go.","situation":"Скажи Go"`, "готовой фразы"},
		{"ситуация у лишнего вопроса", `"npc":"PN"`, `"situation":"S","npc":"PN"`, "не бывает situation"},
		{"звук без подсказки", `"SH"`, `""`, "пустое поле hint"},
		{"звука нет в слове", `"letter":"f"`, `"letter":"z"`, "нет \"z\""},
		{"слова со звуком нет в ответах", `"words":["foo"]}],"scenes"`, `"words":["fab"]}],"scenes"`, "нет свободной реплики"},
		{"двум звукам не хватило реплик", `"sounds":[`, `"sounds":[{"letter":"o","hint":"H","words":["foo"]},`, "звук \"f\": нет свободной"},
		{"нет концовки", `"ending":"E"`, `"ending":""`, "пустое поле ending"},
		{"нет итога", `"skills":"SK"`, `"skills":""`, "пустое поле skills"},
		{"нет текста для карты", `"TS"`, `""`, "пустое поле teaser"},
		{"станция за краем карты", `"x":10`, `"x":1440`, "нужно место на карте"},
		{"будущая станция без названия", `"ST"`, `""`, "в soon нужны"},
		{"глава без названия", `"CT"`, `""`, "у главы 1 нужны"},
		{"станции нет в главах", `"scenes":["s0","s1"]}]`, `"scenes":["s0"]}]`, "в главах станции"},
		{"форма не из списка", `"ending":"E"`, `"ending":"E","as":{"she":{"ending":"F"}}`, "среди других форм её нет"},
		{"имя вместе с плитками", `"extraTiles":["boo"],`, `"extraTiles":["boo"],"name":true,`, "extraTiles не нужны"},
		{"неудобный вопрос среди своих", `"image":"pic",`, `"image":"pic","home":true,`, "среди своих"},
		{"нет имени героя", `"HN"`, `""`, "hero: пустое поле name"},
		{"портрет с путём", `"face"`, `"../face.svg"`, "portrait"},
		{"нет фразы, когда поверили", `"BN"`, `""`, "believed: пустое поле npc"},
		{"фраза без перевода", `"BT"`, `""`, "believed: пустое поле npcTranslation"},
		{"нет задания", `"practice":"PR"`, `"practice":""`, "пустое поле practice"},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			dir := filepath.Join(t.TempDir(), "xx-yy")
			if err := os.Mkdir(dir, 0o755); err != nil {
				t.Fatal(err)
			}
			for name, text := range map[string]string{"pack.json": pack, "s0.json": scene} {
				if tt.old != "" {
					text = strings.Replace(text, tt.old, tt.new, 1)
				}
				if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
					t.Fatal(err)
				}
			}
			_, err := Load(dir)
			if tt.want == "" && err != nil {
				t.Fatal(err)
			}
			if tt.want != "" && (err == nil || !strings.Contains(err.Error(), tt.want)) {
				t.Errorf("ждали ошибку с %q, получили %v", tt.want, err)
			}
		})
	}
}

func TestAnswerTiles(t *testing.T) {
	l := Line{Accept: []string{"Мене звати Марко!", "Марко"}}
	if got := strings.Join(l.AnswerTiles(), "|"); got != "мене|звати|Марко" {
		t.Errorf("получили %s", got)
	}
}

func TestCheckPrefersTrapWithReaction(t *testing.T) {
	l := Line{
		Accept:    []string{"Один тиждень"},
		Traps:     map[string]string{"одну": "род", "неділю": "воскресенье"},
		Reactions: map[string]Reaction{"неділю": {"Тільки в неділю?", "Только в воскресенье?"}},
	}
	for text, want := range map[string]string{"одну неділю": "неділю", "одну тиждень": "одну"} {
		if got := l.Check(text, check.ForeignRules{}); got.Verdict != check.Trap || got.Word != want {
			t.Errorf("%q: получили %+v", text, got)
		}
	}
}

// Реплику в повторении находят по id, поэтому в двух сценах он не повторяется.
func TestLineIDsAreUniqueInCourse(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "xx-yy")
	if err := os.Mkdir(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	for name, text := range map[string]string{
		"pack.json": strings.Replace(pack, `["s0"]`, `["s0","s1"]`, 1),
		"s0.json":   scene,
		"s1.json":   strings.Replace(scene, `"id":"s0"`, `"id":"s1"`, 1),
	} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte(text), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := Load(dir); err == nil || !strings.Contains(err.Error(), "уже есть в сцене s0") {
		t.Errorf("получили %v", err)
	}
}

// Звук занимает первую свободную реплику, вторую подсказку туда же не ставим.
func TestPlaceSounds(t *testing.T) {
	line := func(id, answer string) Line { return Line{ID: id, Accept: []string{answer}} }
	c := &Course{
		Sounds: []Sound{{Letter: "ї", Words: []string{"їду"}}, {Letter: "г", Words: []string{"друга", "потяг"}}},
		Scenes: []*Scene{
			{Lines: []Line{line("a", "Так"), line("b", "Я їду до друга")}},
			{Lines: []Line{line("c", "Потяг запізнився"), line("d", "Їду")}},
		},
	}
	if err := c.placeSounds(); err != nil {
		t.Fatal(err)
	}
	got := ""
	for _, s := range c.Scenes {
		for _, l := range s.Lines {
			if l.Sound != nil {
				got += l.ID + l.Sound.Letter + " "
			}
		}
	}
	if got != "bї cг " {
		t.Errorf("получили %s", got)
	}
}

// Любая форма слова получает подсказку, а реакция персонажа одна на все формы.
func TestForms(t *testing.T) {
	courses, err := LoadAll("../../content")
	if err != nil {
		t.Fatal(err)
	}
	c := courses[slices.IndexFunc(courses, func(c *Course) bool { return c.ID == "uk-ru" })]
	_, l := c.Line("s1_03")
	for word, want := range map[string]check.Verdict{
		"неделя": check.Foreign, "недели": check.Foreign, "неделей": check.Foreign, "чемодана": check.Foreign, "поезда": check.Foreign,
		"неділя": check.Trap, "неділі": check.Trap,
	} {
		if got := l.Check(word, c.Foreign); got.Verdict != want || got.Word != word || got.Hint == "" {
			t.Errorf("%s: получили %+v, ждали %s", word, got, want)
		}
	}
	for form, named := range map[string]string{"недели": "неделю", "неділі": "неділю"} {
		if r := l.Reactions[form]; r.NPC == "" || r != l.Reactions[named] {
			t.Errorf("реакция на %s: %+v", form, r)
		}
	}
}

// Женская форма настоящего курса: реплики и слова те же, меняются только слова о самом человеке.
func TestHeAndShe(t *testing.T) {
	c, err := Load("../../content/uk-ru")
	if err != nil {
		t.Fatal(err)
	}
	she := c.As("she")
	if she == c || c.As("") != c || c.As("he") != c || c.As("кто-то") != c {
		t.Fatal("форма выбрана неверно")
	}
	if c.Words["vtomyvsia"].Text != "втомився" || she.Words["vtomyvsia"].Text != "втомилася" {
		t.Errorf("слово: %q и %q", c.Words["vtomyvsia"].Text, she.Words["vtomyvsia"].Text)
	}
	changed := 0
	for i, sc := range she.Scenes {
		for j, l := range sc.Lines {
			base := c.Scenes[i].Lines[j]
			if l.ID != base.ID || l.Next != base.Next || !slices.Equal(l.Words, base.Words) {
				t.Errorf("%s: прогресс потеряется при смене формы", base.ID)
			}
			if l.Accept[0] != base.Accept[0] {
				changed++
			}
			for _, tile := range l.AnswerTiles() {
				if v := check.Answer(tile, nil, l.Traps, she.Foreign).Verdict; v == check.Foreign || v == check.Trap {
					t.Errorf("%s: верная плитка %q считается ошибкой", l.ID, tile)
				}
			}
			// Чужую форму не наказываем: смысл верный, а свою человек увидит в ответе.
			if v := l.Check(base.Accept[0]+name(l), she.Foreign).Verdict; v != check.Correct {
				t.Errorf("%s: %q - %s", l.ID, base.Accept[0], v)
			}
		}
	}
	if changed < 10 {
		t.Errorf("женских ответов всего %d", changed)
	}
}

func name(l Line) string {
	if l.Name {
		return " Анна"
	}
	return ""
}
