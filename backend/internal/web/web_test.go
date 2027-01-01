package web

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"zanur/internal/store"
	"zanur/internal/story"
)

type client struct {
	t   *testing.T
	h   http.Handler
	now time.Time

	cookie *http.Cookie // сессия, её ставит и убирает сервер
}

// newClient поднимает настоящий контент вместе с маленьким курсом из testdata и входит под новым аккаунтом.
func newClient(t *testing.T) *client {
	t.Helper()
	var courses []*story.Course
	for _, dir := range []string{"../../content", "testdata/content"} {
		cs, err := story.LoadAll(dir)
		if err != nil {
			t.Fatal(err)
		}
		courses = append(courses, cs...)
	}
	st, err := store.Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { st.Close() })
	c := &client{t: t, now: time.Date(2027, 1, 1, 12, 0, 0, 0, time.UTC)}
	c.h = New(courses, st, func() time.Time { return c.now })
	if code, body := c.api("POST", "/api/register", account("test@example.com", "длинный пароль")); code != http.StatusOK {
		t.Fatalf("регистрация: %d %s", code, body)
	}
	return c
}

func (c *client) raw(method, path, body string) (int, string) {
	return c.api(method, "/api/courses"+path, body)
}

// api отправляет запрос вместе с cookie, как это делает браузер.
func (c *client) api(method, path, body string) (int, string) {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if c.cookie != nil {
		r.AddCookie(c.cookie)
	}
	w := httptest.NewRecorder()
	c.h.ServeHTTP(w, r)
	for _, cookie := range w.Result().Cookies() {
		c.cookie = cookie
		if cookie.MaxAge < 0 {
			c.cookie = nil
		}
	}
	return w.Code, w.Body.String()
}

func call[T any](c *client, method, path, body string) T {
	c.t.Helper()
	var v T
	code, text := c.raw(method, path, body)
	if code != http.StatusOK {
		c.t.Fatalf("%s %s: %d %s", method, path, code, text)
	}
	if err := json.Unmarshal([]byte(text), &v); err != nil {
		c.t.Fatal(err)
	}
	return v
}

func answer(item, text string) string {
	b, _ := json.Marshal(answerRequest{item, text})
	return string(b)
}

// Второй курс работает на том же движке, и прогресс курсов не смешивается.
func TestSecondCourse(t *testing.T) {
	c := newClient(t)
	if list := call[[]courseView](c, "GET", "", ""); len(list) != 2 {
		t.Fatalf("курсов %d", len(list))
	} else {
		for _, v := range list {
			if v.Hero.Name == "" || v.Hero.Portrait == "" {
				t.Errorf("курс %s: герой %+v", v.ID, v.Hero)
			}
			if (v.Voice != "") != (v.ID == "uk-ru") {
				t.Errorf("курс %s: голос %q", v.ID, v.Voice)
			}
		}
	}

	const path = "/en-ru/scenes/s0/answer"
	if v := call[answerView](c, "POST", path, answer("s0_01", "хлеб")); v.Verdict != "foreign" || v.Answer != "" {
		t.Errorf("кириллица: %+v", v)
	}
	if v := call[answerView](c, "POST", path, answer("s0_01", "some brad")); v.Verdict != "trap" {
		t.Errorf("ловушка: %+v", v)
	}
	call[struct{}](c, "POST", "/en-ru/scenes/s0/restart", "") // после двух ошибок прозвучал бы лишний вопрос
	if v := call[answerView](c, "POST", path, answer("s0_01", "some bread")); v.Verdict != "correct" || v.Answer != "Some bread" {
		t.Errorf("верный ответ: %+v", v)
	}
	if v := call[sceneView](c, "GET", "/en-ru/scenes/s0", ""); !v.Finished || v.Ending == "" || v.Line != nil {
		t.Errorf("сцена не закончилась: %+v", v)
	}

	if v := call[sceneView](c, "GET", "/en-ru/scenes/s0", ""); v.Skills == "" || v.Practice == "" || v.Next != nil {
		t.Errorf("итог единственной сцены: %+v", v)
	}

	// В украинском курсе тоже есть s0 и s0_01, но он не сдвинулся.
	uk := call[homeView](c, "GET", "/uk-ru/home", "")
	if uk.Due != 0 || uk.Scenes[0].Started || uk.Scenes[0].Line != 1 || uk.Scenes[0].Title != "Ночной поезд" {
		t.Errorf("прогресс смешался: %+v", uk)
	}

	r := call[reviewView](c, "GET", "/en-ru/review", "")
	if r.Left != 1 || r.Card == nil || r.Card.Word != "bread" || r.Card.Image != "shop" {
		t.Fatalf("повторение: %+v", r)
	}
	if v := call[answerView](c, "POST", "/en-ru/review/answer", answer("bread", "Bread")); v.Verdict != "correct" {
		t.Errorf("повторение: %+v", v)
	}
	if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Left != 0 {
		t.Errorf("слово не ушло: %+v", r)
	}
	c.now = c.now.AddDate(0, 1, 0)
	if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Card == nil {
		t.Errorf("слово не вернулось через месяц: %+v", r)
	}
}

// Сцены открываются по порядку, но открытая уже не закрывается.
func TestScenesOpenInOrder(t *testing.T) {
	c := newClient(t)
	open := func() (got []bool) {
		t.Helper()
		for _, s := range call[homeView](c, "GET", "/uk-ru/home", "").Scenes {
			got = append(got, s.Open)
		}
		return got
	}
	check := func(when string, want ...bool) { // остальные сцены закрыты
		t.Helper()
		got := open()
		if !slices.Equal(got[:len(want)], want) || slices.Contains(got[len(want):], true) {
			t.Errorf("%s: %v, ждали %v", when, got, want)
		}
	}
	pass := func(scene string) {
		t.Helper()
		for v := (sceneView{}); !v.Finished; {
			v = call[sceneView](c, "GET", "/uk-ru/scenes/"+scene, "")
			if v.Line != nil {
				call[map[string]string](c, "POST", "/uk-ru/scenes/"+scene+"/reveal", answer(v.Line.ID, ""))
			}
		}
	}

	check("в начале", true, false)
	for _, r := range [][3]string{{"GET", "", ""}, {"POST", "/answer", answer("s1_01", "ні")}, {"POST", "/reveal", answer("s1_01", "")}} {
		if code, body := c.raw(r[0], "/uk-ru/scenes/s1"+r[1], r[2]); code != http.StatusForbidden || !strings.Contains(body, "закрыта") {
			t.Errorf("закрытая сцена, %s %s: %d %s", r[0], r[1], code, body)
		}
	}
	pass("s0")
	check("после первой", true, true, false)
	call[struct{}](c, "POST", "/uk-ru/scenes/s0/restart", "")
	check("первую проходят ещё раз", true, true, false)
	pass("s1")
	call[struct{}](c, "POST", "/uk-ru/scenes/s1/restart", "")
	check("и вторую тоже", true, true, true, false)
}

// Когда повторять нечего, сервер говорит, когда вернётся ближайшая карточка.
func TestReviewNext(t *testing.T) {
	c := newClient(t)
	if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Left != 0 || r.Next != 0 {
		t.Errorf("карточек ещё не было: %+v", r)
	}
	call[answerView](c, "POST", "/en-ru/scenes/s0/answer", answer("s0_01", "some bread"))
	if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Card == nil || r.Next != 0 {
		t.Errorf("есть что повторить: %+v", r)
	}
	call[answerView](c, "POST", "/en-ru/review/answer", answer("bread", "bread"))
	r := call[reviewView](c, "GET", "/en-ru/review", "")
	if wait := time.Unix(r.Next, 0).Sub(c.now); r.Left != 0 || wait <= 0 || wait > 48*time.Hour {
		t.Errorf("реплика вернётся через %v: %+v", wait, r)
	}
}

// Названия станций и глав, до которых не дошли, в браузер не уходят.
func TestMapKeepsSecrets(t *testing.T) {
	c := newClient(t)
	pass := func(scene string) {
		for v := (sceneView{}); !v.Finished; {
			v = call[sceneView](c, "GET", "/uk-ru/scenes/"+scene, "")
			if v.Line != nil {
				call[map[string]string](c, "POST", "/uk-ru/scenes/"+scene+"/reveal", answer(v.Line.ID, ""))
			}
		}
	}
	see := func(when string, want, secret []string) homeView {
		t.Helper()
		_, body := c.raw("GET", "/uk-ru/home", "")
		for _, s := range want {
			if !strings.Contains(body, s) {
				t.Errorf("%s: нет %q", when, s)
			}
		}
		for _, s := range secret {
			if strings.Contains(body, s) {
				t.Errorf("%s: видно %q", when, s)
			}
		}
		return call[homeView](c, "GET", "/uk-ru/home", "")
	}
	see("в начале", []string{"Кафе", "Тебя не знают"}, []string{"Гостиница", "Рынок", "Аптека", "Дом", "Тебе что-то нужно"})
	for _, s := range []string{"s0", "s1", "s2"} {
		pass(s)
	}
	h := see("вторая глава", []string{"Гостиница", "Рынок", "Аптека", "Тебе что-то нужно"}, []string{"Редакция", "Здесь знали Марка"})
	if len(h.Chapters) != 4 {
		t.Fatalf("глав %d", len(h.Chapters))
	}
}

// Станция, для которой сцены ещё нет: пока не всё пройдено, о ней ничего не рассказываем.
func TestSoon(t *testing.T) {
	c := newClient(t)
	if h := call[homeView](c, "GET", "/en-ru/home", ""); len(h.Soon) != 1 || h.Soon[0].Title != "Пекарня" || h.Soon[0].Teaser != "" {
		t.Errorf("в начале: %+v", h.Soon)
	}
	call[answerView](c, "POST", "/en-ru/scenes/s0/answer", answer("s0_01", "some bread"))
	if h := call[homeView](c, "GET", "/en-ru/home", ""); h.Soon[0].Teaser != "Печь уже горячая." {
		t.Errorf("всё пройдено: %+v", h.Soon)
	}
}

// Дома подозрения нет, а в финале человек называет своё имя, и оно попадает в паспорт.
func TestHomeAndOwnName(t *testing.T) {
	c := newClient(t)
	courses, err := story.LoadAll("../../content")
	if err != nil {
		t.Fatal(err)
	}
	course := courses[slices.IndexFunc(courses, func(c *story.Course) bool { return c.ID == "uk-ru" })]
	for _, sc := range course.Scenes {
		base := "/uk-ru/scenes/" + sc.ID
		for _, l := range sc.Lines {
			if sc.Home && !l.Name {
				if v := call[sceneAnswerView](c, "POST", base+"/answer", answer(l.ID, "ы")); v.Verdict != "foreign" || v.Suspicion != 0 || v.Pressure {
					t.Errorf("%s, дома за слово не подозревают: %+v", l.ID, v)
				}
			}
			if !l.Name {
				call[map[string]string](c, "POST", base+"/reveal", answer(l.ID, ""))
				continue
			}
			if v := call[sceneView](c, "GET", base, ""); len(v.Line.Tiles) != 0 || v.Name != "" {
				t.Errorf("имя из плиток не собрать: %+v", v.Line)
			}
			for text, want := range map[string]string{
				"Мене звати": "wrong", "Мене звати Марк": "trap", "Меня зовут Саргис": "foreign", "да": "foreign",
				"я не хочу казати своє ім'я": "wrong",
			} {
				if v := call[sceneAnswerView](c, "POST", base+"/answer", answer(l.ID, text)); string(v.Verdict) != want {
					t.Errorf("%q: %s, ждали %s", text, v.Verdict, want)
				}
			}
			// Буква «э» в имени родной язык не выдаёт.
			if v := call[sceneAnswerView](c, "POST", base+"/answer", answer(l.ID, "мене звати Эльвира О'Ніл")); v.Verdict != "correct" || v.Answer != "мене звати Эльвира О'Ніл" {
				t.Fatalf("имя не приняли: %+v", v)
			}
		}
		v := call[sceneView](c, "GET", base, "")
		if !v.Finished || sc.Home && v.Believed == nil {
			t.Fatalf("%s: %+v", sc.ID, v)
		}
		if last := sc == course.Scenes[len(course.Scenes)-1]; last != (v.Name == "Эльвира О'Ніл") {
			t.Errorf("%s: имя в паспорте %q", sc.ID, v.Name)
		}
	}
}

// Словарь и главная телефона: слова появляются после сцены, а рисунок закрытой станции не выдаём.
func TestWordsAndHome(t *testing.T) {
	c := newClient(t)
	if words := call[[]wordView](c, "GET", "/uk-ru/words", ""); len(words) != 0 {
		t.Errorf("слова до первой сцены: %+v", words)
	}
	h := call[homeView](c, "GET", "/uk-ru/home", "")
	if h.Scenes[0].Image != "train" || h.Scenes[0].Chapter != 1 || h.Scenes[1].Image != "" {
		t.Errorf("первая и закрытая станции: %+v", h.Scenes[:2])
	}
	for {
		v := call[sceneView](c, "GET", "/uk-ru/scenes/s0", "")
		if v.Line == nil {
			break
		}
		call[map[string]string](c, "POST", "/uk-ru/scenes/s0/reveal", answer(v.Line.ID, ""))
	}
	words := call[[]wordView](c, "GET", "/uk-ru/words", "")
	if len(words) == 0 || words[0].Text == "" || words[0].Scene != "s0" || words[0].Image != "train" || words[0].Phrase == "" || words[0].Hard {
		t.Fatalf("слова после сцены: %+v", words)
	}
	h = call[homeView](c, "GET", "/uk-ru/home", "")
	if len(h.Next) != 3 || h.Next[0] != words[0].Translation {
		t.Errorf("что повторить: %v", h.Next)
	}
	// Открыл ответ - слово трудное и вернётся позже.
	r := call[reviewView](c, "GET", "/uk-ru/review", "")
	v := call[answerView](c, "POST", "/uk-ru/review/reveal", answer(r.Card.Word, ""))
	words = call[[]wordView](c, "GET", "/uk-ru/words", "")
	if !words[0].Hard || words[0].Due != v.Due || v.Due <= c.now.Unix() {
		t.Errorf("после «Не помню»: %+v, вернётся %d", words[0], v.Due)
	}
}

// «Он» или «она»: выбор меняет слова, а прогресс остаётся.
func TestForm(t *testing.T) {
	c := newClient(t)
	course := func() courseView {
		all := call[[]courseView](c, "GET", "", "")
		return all[slices.IndexFunc(all, func(v courseView) bool { return v.ID == "uk-ru" })]
	}
	if v := course(); len(v.Forms) != 2 || v.Form != "" {
		t.Fatalf("до выбора: %+v", v)
	}
	line := func() *lineView { return call[sceneView](c, "GET", "/uk-ru/scenes/s6", "").Line }
	for _, scene := range []string{"s0", "s1", "s2", "s3", "s4", "s5"} {
		for {
			v := call[sceneView](c, "GET", "/uk-ru/scenes/"+scene, "")
			if v.Line == nil {
				break
			}
			call[map[string]string](c, "POST", "/uk-ru/scenes/"+scene+"/reveal", answer(v.Line.ID, ""))
		}
	}
	if l := line(); l.Task != "Я был в дороге." || !slices.Contains(l.Tiles, "був") {
		t.Errorf("без выбора: %+v", l)
	}
	before := call[homeView](c, "GET", "/uk-ru/home", "")
	call[struct{}](c, "POST", "/uk-ru/form", `{"form":"she"}`)
	if l := line(); l.Task != "Я была в дороге." || !slices.Contains(l.Tiles, "була") || slices.Contains(l.Tiles, "був") {
		t.Errorf("она: %+v", l)
	}
	if v := call[sceneAnswerView](c, "POST", "/uk-ru/scenes/s6/answer", answer("s6_01", "Я був у дорозі")); v.Verdict != "correct" || v.Answer != "Я була у дорозі" {
		t.Errorf("ответ: %+v", v)
	}
	if h := call[homeView](c, "GET", "/uk-ru/home", ""); course().Form != "she" || h.Words < before.Words {
		t.Errorf("прогресс после смены: %d слов, было %d", h.Words, before.Words)
	}
	call[struct{}](c, "POST", "/uk-ru/form", `{"form":"he"}`)
	if course().Form != "he" {
		t.Error("обратно не меняется")
	}
	for path, body := range map[string]string{"/uk-ru/form": `{"form":"they"}`, "/en-ru/form": `{"form":"she"}`} {
		c.want(400, "POST", "/api/courses"+path, body)
	}
}

// Каждую сцену настоящего курса можно пройти до конца, слова попадают в повторение.
func TestWalkRealScenes(t *testing.T) {
	c := newClient(t)
	courses, err := story.LoadAll("../../content")
	if err != nil {
		t.Fatal(err)
	}
	for _, course := range courses {
		for n, sc := range course.Scenes {
			base := "/" + course.ID + "/scenes/" + sc.ID
			for i, l := range sc.Lines {
				v := call[sceneView](c, "GET", base, "")
				if v.Number != i+1 || v.Line == nil || v.Line.ID != l.ID {
					t.Fatalf("%s: ждали %s, получили %+v", base, l.ID, v)
				}
				text := l.Accept[0]
				if l.Name {
					text += " Саргіс"
				}
				call[answerView](c, "POST", base+"/answer", answer(l.ID, text))
			}
			v := call[sceneView](c, "GET", base, "")
			if !v.Finished || v.Skills != sc.Skills || v.Practice != sc.Practice || v.Live != sc.Live || v.Believed == nil || *v.Believed != sc.Believed {
				t.Errorf("%s: нет итога: %+v", base, v)
			}
			if last := n == len(course.Scenes)-1; last != (v.Next == nil) || !last && v.Next.ID != course.Scenes[n+1].ID {
				t.Errorf("%s: следующая сцена %+v", base, v.Next)
			}
		}
		if h := call[homeView](c, "GET", "/"+course.ID+"/home", ""); h.Due != len(course.Words) || h.Words != len(course.Words) {
			t.Errorf("%s: к повторению %d, в памяти %d из %d", course.ID, h.Due, h.Words, len(course.Words))
		}
	}
}

func TestTilesAndNewWords(t *testing.T) {
	c := newClient(t)
	v := call[sceneView](c, "GET", "/en-ru/scenes/s0", "")
	if v.Image != "shop" {
		t.Errorf("рисунок: %q", v.Image)
	}
	slices.Sort(v.Line.Tiles)
	if got := strings.Join(v.Line.Tiles, "|"); got != "brad|bread|some|хлеб" {
		t.Errorf("плитки: %s", got)
	}
	if want := []newWord{{"bread", "хлеб"}}; !slices.Equal(v.Line.NewWords, want) {
		t.Errorf("новые слова: %v", v.Line.NewWords)
	}
	// Слово уже в карточках, при втором прохождении оно не новое.
	call[answerView](c, "POST", "/en-ru/scenes/s0/answer", answer("s0_01", "some bread"))
	call[struct{}](c, "POST", "/en-ru/scenes/s0/restart", "")
	if v = call[sceneView](c, "GET", "/en-ru/scenes/s0", ""); v.Line.NewWords == nil || len(v.Line.NewWords) != 0 {
		t.Errorf("слово всё ещё новое: %v", v.Line.NewWords)
	}
}

// Порядок плиток меняется, иначе по нему можно узнать ответ.
func TestTilesAreShuffled(t *testing.T) {
	c := newClient(t)
	orders := map[string]bool{}
	for range 50 {
		orders[strings.Join(call[sceneView](c, "GET", "/uk-ru/scenes/s0", "").Line.Tiles, "|")] = true
	}
	if len(orders) < 2 {
		t.Error("плитки всегда в одном порядке")
	}
}

// До верного ответа в браузер не уходят ни готовые ответы, ни ловушки, ни список лишних плиток.
func TestAnswersDoNotLeak(t *testing.T) {
	c := newClient(t)
	_, body := c.raw("GET", "/en-ru/scenes/s0", "")
	for _, secret := range []string{"Some bread", "accept", "traps", "extraTiles", "это имя", "skills", "practice", "believed", "I trust you"} {
		if strings.Contains(body, secret) {
			t.Errorf("в сцене видно %q: %s", secret, body)
		}
	}
	for _, text := range []string{"some brod", "water"} {
		_, body = c.raw("POST", "/en-ru/scenes/s0/answer", answer("s0_01", text))
		if strings.Contains(strings.ToLower(body), "bread") {
			t.Errorf("%q: виден ответ: %s", text, body)
		}
	}
	// «А це ваша валіза?» содержит ответ, поэтому реплика в повторении скрыта.
	uk := newClient(t)
	for _, id := range []string{"s0_01", "s0_02", "s0_07", "s0_03", "s0_04"} {
		uk.raw("POST", "/uk-ru/scenes/s0/reveal", answer(id, ""))
	}
	for {
		r := call[reviewView](uk, "GET", "/uk-ru/review", "")
		if r.Card == nil {
			t.Fatal("валіза не попала в повторение")
		}
		if r.Card.Word == "valiza" {
			if r.Card.NPC != "" {
				t.Errorf("реплика выдаёт ответ: %q", r.Card.NPC)
			}
			break
		}
		uk.raw("POST", "/uk-ru/review/reveal", answer(r.Card.Word, ""))
	}
}

func TestRevealAndRestart(t *testing.T) {
	c := newClient(t)
	v := call[map[string]string](c, "POST", "/uk-ru/scenes/s0/reveal", answer("s0_01", ""))
	if v["answer"] != "Добрий вечір" {
		t.Errorf("ответ: %v", v)
	}
	if s := call[sceneView](c, "GET", "/uk-ru/scenes/s0", ""); s.Number != 2 {
		t.Errorf("история не пошла дальше: %+v", s)
	}
	// Повторный запрос по пройденной реплике ничего не сдвигает.
	if code, _ := c.raw("POST", "/uk-ru/scenes/s0/reveal", answer("s0_01", "")); code != http.StatusConflict {
		t.Errorf("код %d", code)
	}
	call[struct{}](c, "POST", "/uk-ru/scenes/s0/restart", "")
	if s := call[sceneView](c, "GET", "/uk-ru/scenes/s0", ""); s.Number != 1 {
		t.Errorf("сцена не началась заново: %+v", s)
	}
	if h := call[homeView](c, "GET", "/uk-ru/home", ""); h.Due != 1 {
		t.Errorf("слова пропали после перезапуска: %+v", h)
	}
}

// Слово, в котором ошибся, возвращается раньше, даже если потом исправился.
// Опечатка на расписание не влияет.
func TestReviewMistakeComesBackSooner(t *testing.T) {
	dueAfterDay := func(first string) bool {
		c := newClient(t)
		c.raw("POST", "/en-ru/scenes/s0/reveal", answer("s0_01", ""))
		call[answerView](c, "POST", "/en-ru/review/answer", answer("bread", first))
		// Ушёл на главную и вернулся: карточка помнит ошибку, а опечатка ошибкой не считается.
		if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Card == nil || r.Card.Failed != (first == "water") {
			t.Errorf("после %q: %+v", first, r.Card)
		}
		call[answerView](c, "POST", "/en-ru/review/answer", answer("bread", "bread"))
		c.now = c.now.AddDate(0, 0, 1)
		return call[reviewView](c, "GET", "/en-ru/review", "").Card != nil
	}
	if !dueAfterDay("water") {
		t.Error("после ошибки слово должно вернуться завтра")
	}
	if dueAfterDay("braed") {
		t.Error("после опечатки слово не должно возвращаться завтра")
	}
}

func TestBadRequests(t *testing.T) {
	c := newClient(t)
	tests := []struct {
		method, path, body string
		code               int
	}{
		{"GET", "/xx/home", "", 404},
		{"GET", "/uk-ru/scenes/nope", "", 404},
		{"POST", "/uk-ru/scenes/s0/answer", "{", 400},
		{"POST", "/uk-ru/scenes/s0/answer", answer("s0_01", " ?! "), 400},
		{"POST", "/uk-ru/scenes/s0/answer", answer("s0_01", strings.Repeat("я", 301)), 400},
		{"POST", "/uk-ru/scenes/s0/answer", answer("s0_05", "так"), 409},
		{"POST", "/uk-ru/review/answer", answer("tak", "так"), 409},
	}
	for _, tt := range tests {
		if code, body := c.raw(tt.method, tt.path, tt.body); code != tt.code {
			t.Errorf("%s %s: %d вместо %d: %s", tt.method, tt.path, code, tt.code, body)
		}
	}
}

func TestSuspicionInScene(t *testing.T) {
	c := newClient(t)
	const base = "/en-ru/scenes/s0"
	say := func(item, text string) sceneAnswerView {
		t.Helper()
		return call[sceneAnswerView](c, "POST", base+"/answer", answer(item, text))
	}
	scene := func() sceneView { t.Helper(); return call[sceneView](c, "GET", base, "") }

	if v := say("s0_01", "some brad"); v.Suspicion != 1 || v.Reaction == nil || v.Reaction.NPC != "Who is Brad?" {
		t.Fatalf("реакция на ловушку: %+v", v)
	}
	if v := say("s0_01", "water"); v.Suspicion != 1 {
		t.Fatalf("неверный ответ: %+v", v)
	}
	// Два слова на родном языке в одном ответе - всё равно +1.
	if v := say("s0_01", "немного хлеба"); v.Suspicion != 2 || v.Reaction != nil || !v.Pressure {
		t.Fatalf("родной язык: %+v", v)
	}

	// Лишний вопрос вместо реплики. На саму реплику пока не ответить.
	if s := scene(); s.Line.ID != "s0_pressure" || s.Number != 1 || s.Suspicion != 2 {
		t.Fatalf("лишний вопрос: %+v", s)
	}
	if code, _ := c.raw("POST", base+"/answer", answer("s0_01", "bread")); code != http.StatusConflict {
		t.Errorf("код %d", code)
	}
	if v := say("s0_pressure", "канада"); v.Suspicion != 3 || v.Pressure {
		t.Errorf("ошибка на лишнем вопросе: %+v", v)
	}
	if v := say("s0_pressure", "from Canada"); v.Verdict != "correct" || v.Suspicion != 2 {
		t.Errorf("верно на лишний вопрос: %+v", v)
	}

	// Вернулись на то же место, второй раз не спрашивают.
	if s := scene(); s.Finished || s.Line.ID != "s0_01" {
		t.Fatalf("не то место: %+v", s)
	}
	for range 3 {
		if v := say("s0_01", "хлеб"); v.Pressure {
			t.Fatalf("вопрос задан второй раз: %+v", v)
		}
	}
	if v := say("s0_01", "bread"); v.Suspicion != 4 {
		t.Errorf("верно не с первой попытки: %+v", v)
	}
	if s := scene(); !s.Finished || s.Ending == "" || s.Believed != nil {
		t.Errorf("с полной шкалой история закончилась не так: %+v", s)
	}

	call[struct{}](c, "POST", base+"/restart", "")
	if s := scene(); s.Suspicion != 0 {
		t.Errorf("шкала не обнулилась: %+v", s)
	}
	say("s0_01", "хлеб")
	if v := say("s0_01", "хлеб"); !v.Pressure {
		t.Error("в новом прохождении вопрос должен быть снова")
	}
	// «Показать ответ» на лишнем вопросе тоже ведёт дальше, шкала остаётся.
	call[map[string]string](c, "POST", base+"/reveal", answer("s0_pressure", ""))
	if s := scene(); s.Line.ID != "s0_01" || s.Suspicion != 2 {
		t.Errorf("после показа ответа: %+v", s)
	}
}

// В каждой настоящей сцене вопросы идут по нарастающей, и сцену всё равно можно пройти.
func TestQuestionsGrowInRealScenes(t *testing.T) {
	c := newClient(t)
	courses, err := story.LoadAll("../../content")
	if err != nil {
		t.Fatal(err)
	}
	for _, course := range courses {
		for _, sc := range course.Scenes {
			if sc.Home {
				continue // среди своих подозрения нет
			}
			base := "/" + course.ID + "/scenes/" + sc.ID
			bad := string([]rune(course.Foreign.Letters)[0]) // буква родного языка поднимает подозрение
			say := func(l story.Line, text string, level int, pressure bool) {
				t.Helper()
				v := call[sceneAnswerView](c, "POST", base+"/answer", answer(l.ID, text))
				if v.Suspicion != level || v.Pressure != pressure {
					t.Fatalf("%s, %q: ждали %d и %v, получили %+v", l.ID, text, level, pressure, v)
				}
			}
			ask := func(level, after int) {
				t.Helper()
				q := sc.Question(level)
				if q == nil {
					t.Fatalf("%s: нет вопроса на делении %d", base, level)
				}
				if s := call[sceneView](c, "GET", base, ""); s.Line.ID != q.ID {
					t.Fatalf("ждали вопрос %s, получили %+v", q.ID, s.Line)
				}
				say(q.Line, q.Accept[0], after, false)
			}
			l := sc.Lines
			say(l[0], bad, 1, false)
			say(l[0], bad, 2, true)
			ask(2, 1)
			say(l[0], bad, 2, false)
			say(l[0], bad, 3, false) // обычную реплику ещё не прошли, вопрос подождёт
			say(l[0], l[0].Accept[0], 3, false)
			say(l[1], l[1].Accept[0], 2, false)
			say(l[2], bad, 3, true)
			ask(3, 2)
			say(l[2], l[2].Accept[0], 2, false)
			say(l[3], bad, 3, false)
			say(l[3], bad, 4, true)
			ask(4, 2)
			for i, line := range l[3:] {
				say(line, line.Accept[0], max(2-i, 0), false)
			}
			if s := call[sceneView](c, "GET", base, ""); !s.Finished {
				t.Errorf("%s не закончилась: %+v", base, s)
			}
		}
	}
}

func TestFirstTryLowersSuspicion(t *testing.T) {
	c := newClient(t)
	const path = "/uk-ru/scenes/s0/answer"
	call[sceneAnswerView](c, "POST", path, answer("s0_01", "добрый вечер"))
	if v := call[sceneAnswerView](c, "POST", path, answer("s0_01", "добрий вечір")); v.Suspicion != 1 {
		t.Errorf("исправился: %+v", v)
	}
	if v := call[sceneAnswerView](c, "POST", path, answer("s0_02", "так")); v.Suspicion != 0 {
		t.Errorf("с первой попытки: %+v", v)
	}
}

// Реплика проходит все ступени, и каждая отдаёт в браузер только свою подсказку.
func TestLineStages(t *testing.T) {
	c := newClient(t)
	call[answerView](c, "POST", "/en-ru/scenes/s0/answer", answer("s0_01", "water"))
	call[answerView](c, "POST", "/en-ru/scenes/s0/answer", answer("s0_01", "some bread"))
	call[answerView](c, "POST", "/en-ru/review/answer", answer("bread", "bread"))
	if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Left != 0 {
		t.Fatalf("реплика должна ждать до завтра: %+v", r)
	}

	say := func(text string) answerView {
		t.Helper()
		return call[answerView](c, "POST", "/en-ru/review/lines/answer", answer("s0_01", text))
	}
	// wait ждёт, пока реплика вернётся, а слово, если оно мешает, повторяет.
	wait := func(stage, task, situation string) {
		t.Helper()
		c.now = c.now.AddDate(0, 0, 85) // меньше 90 дней, иначе кончится сессия
		if r := call[reviewView](c, "GET", "/en-ru/review", ""); r.Card != nil {
			call[answerView](c, "POST", "/en-ru/review/answer", answer("bread", "bread"))
		}
		if h := call[homeView](c, "GET", "/en-ru/home", ""); h.Due != 1 {
			t.Fatalf("на главной к повторению %d", h.Due)
		}
		l := call[reviewView](c, "GET", "/en-ru/review", "").Line
		if l == nil || l.Stage != stage || l.Task != task || l.Situation != situation || l.NPC == "" || l.Image != "shop" {
			t.Fatalf("ждали %s, получили %+v", stage, l)
		}
	}
	const task, situation = "Немного хлеба.", "Дома нечего намазать маслом."

	wait("translation", task, "") // в сцене ошибся
	if v := say("some bread"); v.Verdict != "correct" || v.Answer != "Some bread" {
		t.Errorf("верный ответ: %+v", v)
	}
	if code, _ := c.raw("POST", "/en-ru/review/lines/answer", answer("s0_01", "bread")); code != http.StatusConflict {
		t.Errorf("второй раз за день: код %d", code)
	}
	wait("situation", "", situation)
	say("bread")
	wait("free", "", "")
	if v := say("water"); v.Verdict != "wrong" || v.Answer != "" {
		t.Errorf("неузнанный ответ: %+v", v)
	}
	if l := call[reviewView](c, "GET", "/en-ru/review", "").Line; l == nil || l.Failed {
		t.Errorf("неузнанный ответ без подсказки - не ошибка: %+v", l)
	}
	if v := call[answerView](c, "POST", "/en-ru/review/lines/reveal", answer("s0_01", "")); v.Answer != "Some bread" || v.Due <= c.now.Unix() {
		t.Errorf("показать ответ: %v", v)
	}
	wait("free", "", "") // без последствий
	say("brad")
	if l := call[reviewView](c, "GET", "/en-ru/review", "").Line; l == nil || !l.Failed {
		t.Errorf("карточка забыла ошибку: %+v", l)
	}
	say("bread")
	wait("situation", "", situation) // ловушка опустила на ступень
}

// С первой попытки реплика начинает сразу с ситуации. Лишний вопрос карточкой не становится.
func TestFirstTryStartsFromSituation(t *testing.T) {
	c := newClient(t)
	const path = "/uk-ru/scenes/s0/"
	call[answerView](c, "POST", path+"answer", answer("s0_01", "добрий вечір"))
	call[answerView](c, "POST", path+"answer", answer("s0_02", "да"))
	call[answerView](c, "POST", path+"answer", answer("s0_02", "нет"))
	call[answerView](c, "POST", path+"answer", answer("s0_q2", "ні"))
	call[answerView](c, "POST", path+"answer", answer("s0_02", "так"))
	c.now = c.now.AddDate(0, 0, 1)
	for { // сначала идут слова
		r := call[reviewView](c, "GET", "/uk-ru/review", "")
		if r.Card == nil {
			break
		}
		call[answerView](c, "POST", "/uk-ru/review/reveal", answer(r.Card.Word, ""))
	}
	for _, want := range []struct{ id, stage string }{{"s0_01", "situation"}, {"s0_02", "translation"}} {
		l := call[reviewView](c, "GET", "/uk-ru/review", "").Line
		if l == nil || l.ID != want.id || l.Stage != want.stage {
			t.Fatalf("ждали %v, получили %+v", want, l)
		}
		call[answerView](c, "POST", "/uk-ru/review/lines/reveal", answer(l.ID, ""))
	}
	if r := call[reviewView](c, "GET", "/uk-ru/review", ""); r.Left != 0 {
		t.Errorf("осталось лишнее: %+v", r.Line)
	}
}

// Подсказка по звуку приходит только с верным ответом: в ней бывает само слово.
func TestSoundHint(t *testing.T) {
	c := newClient(t)
	const base = "/uk-ru/scenes/s0"
	if _, body := c.raw("GET", base, ""); strings.Contains(body, "sound") {
		t.Errorf("подсказка видна до ответа: %s", body)
	}
	if v := call[answerView](c, "POST", base+"/answer", answer("s0_01", "вечір")); v.Sound != nil {
		t.Errorf("подсказка после ошибки: %+v", v.Sound)
	}
	if v := call[answerView](c, "POST", base+"/answer", answer("s0_01", "добрий вечір")); v.Sound == nil || v.Sound.Letter != "и" || v.Sound.Hint == "" {
		t.Errorf("нет подсказки: %+v", v)
	}
	if v := call[answerView](c, "POST", base+"/answer", answer("s0_02", "так, вільно")); v.Verdict != "correct" || v.Sound != nil {
		t.Errorf("лишняя подсказка: %+v", v)
	}
}
