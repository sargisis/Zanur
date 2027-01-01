// Package web - HTTP API. Тонкий слой: решения принимают check, review и story.
package web

import (
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"maps"
	"math/rand/v2"
	"net/http"
	"slices"
	"strings"
	"time"

	"zanur/internal/check"
	"zanur/internal/review"
	"zanur/internal/store"
	"zanur/internal/story"
	"zanur/internal/suspicion"
)

const maxAnswer = 300 // символов

type server struct {
	courses []*story.Course
	store   *store.Store
	now     func() time.Time
	limit   *limiter
	hashing chan struct{} // места для проверки паролей, см. hash
}

// lesson - один запрос вошедшего человека: store видит только его прогресс.
type lesson struct {
	store *store.Learner
	now   func() time.Time
}

// httpError - ошибка, текст которой можно показать человеку.
type httpError struct {
	code int
	text string
}

func (e httpError) Error() string { return e.text }

func New(courses []*story.Course, st *store.Store, now func() time.Time) http.Handler {
	s := &server{courses, st, now, newLimiter(), make(chan struct{}, maxHashing)}
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/register", handle(s.register))
	mux.HandleFunc("POST /api/login", handle(s.login))
	mux.HandleFunc("POST /api/logout", handle(s.logout))
	mux.HandleFunc("POST /api/account/delete", handle(s.deleteAccount))
	mux.HandleFunc("GET /api/me", handle(s.me))
	mux.HandleFunc("GET /api/courses", handle(s.listCourses))
	const c = "/api/courses/{course}"
	mux.HandleFunc("POST "+c+"/form", s.course((*lesson).chooseForm))
	mux.HandleFunc("GET "+c+"/home", s.course((*lesson).home))
	mux.HandleFunc("GET "+c+"/scenes/{id}", s.course((*lesson).scene))
	mux.HandleFunc("POST "+c+"/scenes/{id}/answer", s.course((*lesson).sceneAnswer))
	mux.HandleFunc("POST "+c+"/scenes/{id}/reveal", s.course((*lesson).sceneReveal))
	mux.HandleFunc("POST "+c+"/scenes/{id}/restart", s.course((*lesson).sceneRestart))
	mux.HandleFunc("GET "+c+"/words", s.course((*lesson).words))
	mux.HandleFunc("GET "+c+"/review", s.course((*lesson).review))
	mux.HandleFunc("POST "+c+"/review/answer", s.course((*lesson).reviewAnswer))
	mux.HandleFunc("POST "+c+"/review/reveal", s.course((*lesson).reviewReveal))
	mux.HandleFunc("POST "+c+"/review/lines/answer", s.course((*lesson).lineAnswer))
	mux.HandleFunc("POST "+c+"/review/lines/reveal", s.course((*lesson).lineReveal))
	// Чужой сайт, открытый в том же браузере, не сможет менять прогресс.
	return http.NewCrossOriginProtection().Handler(mux)
}

// handle отдаёт ответ или ошибку обработчика как JSON.
func handle(h func(http.ResponseWriter, *http.Request) (any, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, 4096)
		body, err := h(w, r)
		var he httpError
		switch {
		case err == nil:
			writeJSON(w, http.StatusOK, body)
		case errors.As(err, &he):
			writeJSON(w, he.code, map[string]string{"error": he.text})
		default:
			log.Printf("%s %s: %v", r.Method, r.URL.Path, err)
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Сервер не справился. Попробуй ещё раз."})
		}
	}
}

// course пускает только вошедших и находит курс из адреса.
func (s *server) course(h func(*lesson, *story.Course, *http.Request) (any, error)) http.HandlerFunc {
	return handle(func(w http.ResponseWriter, r *http.Request) (any, error) {
		u, err := s.user(w, r)
		if err != nil {
			return nil, err
		}
		// Каждый ответ пишется в базу, без предела одним аккаунтом можно забить диск.
		if r.Method == http.MethodPost && !s.limit.allow(fmt.Sprintf("user %d", u.ID), perUser, s.now()) {
			return nil, errTooFast
		}
		i := slices.IndexFunc(s.courses, func(c *story.Course) bool { return c.ID == r.PathValue("course") })
		if i < 0 {
			return nil, httpError{http.StatusNotFound, "Такого курса нет."}
		}
		l := &lesson{s.store.Learner(u.ID), s.now}
		form, err := l.store.Form(s.courses[i].ID)
		if err != nil {
			return nil, err
		}
		return h(l, s.courses[i].As(form), r)
	})
}

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(code)
	if err := json.NewEncoder(w).Encode(v); err != nil {
		log.Printf("ответ не отправлен: %v", err)
	}
}

type courseView struct {
	ID     string       `json:"id"`
	Target string       `json:"target"`
	Native string       `json:"native"`
	Name   string       `json:"name"`
	About  string       `json:"about"`
	Keys   []string     `json:"keys"`
	Voice  string       `json:"voice"` // модель распознавания речи, пусто - голоса у курса нет
	Hero   story.Hero   `json:"hero"`
	Forms  []story.Form `json:"forms"` // пусто - в языке нет разницы
	Form   string       `json:"form"`  // что человек выбрал. Пусто - ещё не выбирал
}

func (s *server) listCourses(w http.ResponseWriter, r *http.Request) (any, error) {
	u, err := s.user(w, r)
	if err != nil {
		return nil, err
	}
	views := []courseView{}
	for _, c := range s.courses {
		form, err := s.store.Learner(u.ID).Form(c.ID)
		if err != nil {
			return nil, err
		}
		views = append(views, courseView{c.ID, c.Target, c.Native, c.Name, c.About, append([]string{}, c.Keys...), c.Voice, c.Hero,
			append([]story.Form{}, c.Forms...), form})
	}
	return views, nil
}

// chooseForm запоминает, как о человеке говорить. Прогресс не меняется: реплики и слова те же, другие только формы.
func (s *lesson) chooseForm(c *story.Course, r *http.Request) (any, error) {
	var req struct {
		Form string `json:"form"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil || !c.HasForm(req.Form) {
		return nil, httpError{http.StatusBadRequest, "Такого варианта в курсе нет."}
	}
	return struct{}{}, s.store.SaveForm(c.ID, req.Form)
}

type homeScene struct {
	ID       string       `json:"id"`
	Title    string       `json:"title"`
	Teaser   string       `json:"teaser"`
	Image    string       `json:"image,omitempty"` // только у открытой: рисунок тоже подсказка
	Chapter  int          `json:"chapter"`         // номер главы, с 1
	Map      *story.Point `json:"map,omitempty"`
	Line     int          `json:"line"` // номер текущей реплики, с 1
	Total    int          `json:"total"`
	Open     bool         `json:"open"` // закрытая ждёт, пока пройдут прошлую
	Started  bool         `json:"started"`
	Finished bool         `json:"finished"`
}

// homeStop - подпись на карте. До главы ещё не дошли - названия нет: впереди пусть будет тайна.
type homeStop struct {
	Title  string      `json:"title"`
	Teaser string      `json:"teaser,omitempty"` // только у первой будущей станции и когда всё до неё пройдено
	Map    story.Point `json:"map"`
}

type homeView struct {
	Soon     []homeStop  `json:"soon"` // станции, которые ещё строятся
	Chapters []homeStop  `json:"chapters"`
	Scenes   []homeScene `json:"scenes"`
	Due      int         `json:"due"`
	Words    int         `json:"words"`          // сколько слов курса уже в повторении
	Next     []string    `json:"next"`           // переводы первых слов, которые пора повторить. Само слово выдало бы ответ
	Name     string      `json:"name,omitempty"` // настоящее имя, если его уже назвали
}

func (s *lesson) home(c *story.Course, _ *http.Request) (any, error) {
	v := homeView{Soon: []homeStop{}, Chapters: []homeStop{}, Next: []string{}}
	reached, passed := 0, true // до какой главы дошли и пройдено ли всё, что есть
	for _, sc := range c.Scenes {
		p, err := s.store.Progress(c.ID, sc.ID)
		if err != nil {
			return nil, err
		}
		open, err := s.open(c, sc, p)
		if err != nil {
			return nil, err
		}
		v.Scenes = append(v.Scenes, homeScene{ID: sc.ID, Title: sc.Title, Teaser: sc.Teaser, Map: sc.Map, Chapter: c.Chapter(sc.ID) + 1,
			Line: current(sc, p) + 1, Total: len(sc.Lines), Open: open, Started: p.Line != "", Finished: p.Finished})
		if open {
			v.Scenes[len(v.Scenes)-1].Image = sc.Image
			reached = max(reached, c.Chapter(sc.ID))
		}
		passed = passed && p.Finished
		if p.Finished {
			name, err := s.ownName(c, sc)
			if err != nil {
				return nil, err
			}
			v.Name = max(v.Name, name)
		}
	}
	if passed && len(c.Soon) > 0 {
		reached = max(reached, c.Chapter(c.Soon[0].ID))
	}
	for i := range v.Scenes {
		if sc := &v.Scenes[i]; c.Chapter(sc.ID) > reached {
			sc.Title, sc.Teaser = "", ""
		}
	}
	for i, st := range c.Soon {
		stop := homeStop{Map: st.Map}
		if c.Chapter(st.ID) <= reached {
			stop.Title = st.Title
		}
		if i == 0 && passed {
			stop.Teaser = st.Teaser
		}
		v.Soon = append(v.Soon, stop)
	}
	for i, ch := range c.Chapters {
		stop := homeStop{Map: ch.Map}
		if i <= reached {
			stop.Title = ch.Title
		}
		v.Chapters = append(v.Chapters, stop)
	}
	words, err := s.due(c)
	if err != nil {
		return nil, err
	}
	lines, err := s.dueLines(c)
	if err != nil {
		return nil, err
	}
	v.Due = len(words) + len(lines)
	for _, card := range words[:min(3, len(words))] {
		v.Next = append(v.Next, c.Words[card.Word].Translation)
	}
	known, err := s.store.Known(c.ID)
	for word := range known {
		if _, ok := c.Words[word]; ok { // слово могли убрать из курса
			v.Words++
		}
	}
	return v, err
}

// ownName - настоящее имя, которое человек назвал в этой сцене. Пусто - в сцене имя не спрашивают.
func (s *lesson) ownName(c *story.Course, sc *story.Scene) (string, error) {
	for _, l := range sc.Lines {
		if l.Name {
			text, err := s.store.LastCorrect(c.ID, l.ID)
			return l.NameIn(text), err
		}
	}
	return "", nil
}

// current - индекс текущей реплики. Если её убрали из контента, начинаем сцену сначала.
func current(sc *story.Scene, p store.Progress) int {
	return max(sc.Index(p.Line), 0)
}

// lineView - реплика без верных ответов и ловушек: их браузеру знать нельзя.
// Плитки перемешаны, и какие из них лишние, здесь не сказано.
type lineView struct {
	ID             string    `json:"id"`
	Speaker        string    `json:"speaker"`
	NPC            string    `json:"npc"`
	NPCTranslation string    `json:"npcTranslation"`
	Task           string    `json:"task"`
	Tiles          []string  `json:"tiles"`
	NewWords       []newWord `json:"newWords"`
}

// newWord - слово, которого ещё нет в карточках. Его показываем до ответа.
type newWord struct {
	Text        string `json:"text"`
	Translation string `json:"translation"`
}

type sceneView struct {
	ID        string    `json:"id"`
	Title     string    `json:"title"`
	Image     string    `json:"image"`
	Live      bool      `json:"live"` // рисунок движется и меняется от подозрения
	Intro     string    `json:"intro"`
	Number    int       `json:"number"` // номер реплики, с 1
	Total     int       `json:"total"`
	Home      bool      `json:"home"` // шкалы подозрения нет
	Finished  bool      `json:"finished"`
	Suspicion int       `json:"suspicion"`
	Line      *lineView `json:"line,omitempty"`
	Ending    string    `json:"ending,omitempty"`
	// Итог, только после конца сцены: в нём бывают фразы из ответов.
	Skills   string          `json:"skills,omitempty"`
	Believed *story.Reaction `json:"believed,omitempty"` // нет - герою не поверили
	Practice string          `json:"practice,omitempty"`
	Name     string          `json:"name,omitempty"` // настоящее имя, если в сцене его назвали
	Next     *nextScene      `json:"next,omitempty"` // у последней сцены нет
}

type nextScene struct {
	ID    string `json:"id"`
	Title string `json:"title"`
}

func (s *lesson) scene(c *story.Course, r *http.Request) (any, error) {
	sc, p, err := s.progress(c, r)
	if err != nil {
		return nil, err
	}
	v := sceneView{ID: sc.ID, Title: sc.Title, Image: sc.Image, Live: sc.Live, Home: sc.Home, Intro: sc.Intro,
		Number: current(sc, p) + 1, Total: len(sc.Lines), Finished: p.Finished, Suspicion: p.Level}
	if p.Finished {
		v.Ending, v.Skills, v.Practice = sc.Ending, sc.Skills, sc.Practice
		if p.Believed() {
			v.Believed = &sc.Believed
		}
		if v.Name, err = s.ownName(c, sc); err != nil {
			return nil, err
		}
		if i := slices.Index(c.Scenes, sc) + 1; i < len(c.Scenes) {
			v.Next = &nextScene{c.Scenes[i].ID, c.Scenes[i].Title}
		}
	} else {
		v.Line, err = s.newLineView(c, currentLine(sc, p))
	}
	return v, err
}

// progress находит сцену из адреса и место, на котором в ней остановились.
func (s *lesson) progress(c *story.Course, r *http.Request) (*story.Scene, store.Progress, error) {
	sc := c.Scene(r.PathValue("id"))
	if sc == nil {
		return nil, store.Progress{}, httpError{http.StatusNotFound, "Такой сцены нет."}
	}
	p, err := s.store.Progress(c.ID, sc.ID)
	if err != nil {
		return nil, p, err
	}
	if open, err := s.open(c, sc, p); err != nil {
		return nil, p, err
	} else if !open {
		return nil, p, httpError{http.StatusForbidden, "Эта станция ещё закрыта. Сначала пройди прошлую."}
	}
	if sc.Question(p.Asking) == nil {
		p.Asking = 0 // вопрос убрали из контента, пока его задавали
	}
	return sc, p, nil
}

// open - можно ли войти в сцену: история идёт по порядку, новая открывается после прошлой.
// Начатую не закрываем, и «Пройти ещё раз» на прошлой сцене следующую тоже не закрывает.
func (s *lesson) open(c *story.Course, sc *story.Scene, p store.Progress) (bool, error) {
	i := slices.Index(c.Scenes, sc)
	if i == 0 || p.Line != "" || p.Finished {
		return true, nil
	}
	last := c.Scenes[i-1]
	before, err := s.store.Progress(c.ID, last.ID)
	if err != nil || before.Finished {
		return before.Finished, err
	}
	passed, err := s.store.Passed(c.ID)
	return passed[last.Lines[len(last.Lines)-1].ID], err
}

// currentLine - на что сейчас отвечают: на реплику сцены или на лишний вопрос.
func currentLine(sc *story.Scene, p store.Progress) story.Line {
	if p.Asking != 0 {
		return sc.Question(p.Asking).Line
	}
	return sc.Lines[current(sc, p)]
}

func (s *lesson) newLineView(c *story.Course, l story.Line) (*lineView, error) {
	known, err := s.store.Known(c.ID)
	if err != nil {
		return nil, err
	}
	words := []newWord{}
	for _, key := range l.Words {
		if !known[key] {
			words = append(words, newWord{c.Words[key].Text, c.Words[key].Translation})
		}
	}
	tiles := []string{}
	if !l.Name {
		tiles = append(l.AnswerTiles(), l.ExtraTiles...)
	}
	rand.Shuffle(len(tiles), func(i, j int) { tiles[i], tiles[j] = tiles[j], tiles[i] })
	return &lineView{l.ID, l.Speaker, l.NPC, l.NPCTranslation, l.Task, tiles, words}, nil
}

type answerRequest struct {
	Item string `json:"item"` // id реплики или ключ слова
	Text string `json:"text"`
}

type answerView struct {
	check.Result
	Answer string     `json:"answer,omitempty"` // только после верного ответа или «Показать ответ»
	Sound  *soundView `json:"sound,omitempty"`  // только после верного ответа: подсказка выдаёт слово
	Due    int64      `json:"due,omitempty"`    // в повторении после верного ответа: когда вернётся, секунды Unix
}

type soundView struct {
	Letter string `json:"letter"`
	Hint   string `json:"hint"`
}

// accepted - что показать после верного ответа на реплику.
func (v *answerView) accepted(l story.Line, text string) {
	v.Answer = l.Accept[0]
	if l.Name {
		v.Answer = strings.TrimSpace(text) // имя знает только сам человек
	}
	if l.Sound != nil {
		v.Sound = &soundView{l.Sound.Letter, l.Sound.Hint}
	}
}

func readAnswer(r *http.Request, needText bool) (answerRequest, error) {
	var req answerRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		return req, httpError{http.StatusBadRequest, "Не удалось прочитать ответ."}
	}
	req.Text = strings.TrimSpace(req.Text)
	if needText && len(check.Words(req.Text)) == 0 {
		return req, httpError{http.StatusBadRequest, "Напиши ответ."}
	}
	if len([]rune(req.Text)) > maxAnswer {
		return req, httpError{http.StatusBadRequest, "Слишком длинный ответ. Напиши короче."}
	}
	return req, nil
}

// sceneAnswerView - ответ сервера в сцене: к проверке добавляется реакция персонажа.
type sceneAnswerView struct {
	answerView
	Suspicion int             `json:"suspicion"`
	Reaction  *story.Reaction `json:"reaction,omitempty"`
	Pressure  bool            `json:"pressure"` // дальше лишний вопрос, а не исправление
}

// lineToAnswer проверяет, что отвечают на ту реплику, на которой стоит сцена.
func (s *lesson) lineToAnswer(c *story.Course, r *http.Request, item string) (*story.Scene, store.Progress, story.Line, error) {
	sc, p, err := s.progress(c, r)
	if err != nil {
		return nil, p, story.Line{}, err
	}
	l := currentLine(sc, p)
	if p.Finished || l.ID != item {
		return nil, p, l, httpError{http.StatusConflict, "Сцена ушла вперёд. Обнови страницу."}
	}
	return sc, p, l, nil
}

func (s *lesson) sceneAnswer(c *story.Course, r *http.Request) (any, error) {
	req, err := readAnswer(r, true)
	if err != nil {
		return nil, err
	}
	sc, p, l, err := s.lineToAnswer(c, r, req.Item)
	if err != nil {
		return nil, err
	}
	v := sceneAnswerView{}
	v.Result = l.Check(req.Text, c.Foreign)
	if err := s.log(c, "scene", l.ID, req.Text, string(v.Verdict)); err != nil {
		return nil, err
	}
	next := p.After(v.Verdict, sc.QuestionLevels())
	if sc.Home {
		next.Level = 0
	}
	v.Suspicion = next.Level
	v.Pressure = next.Asking != 0 && p.Asking == 0
	if reaction, ok := l.Reactions[v.Word]; ok {
		v.Reaction = &reaction
	}
	if v.Verdict == check.Correct {
		v.accepted(l, req.Text)
		return v, s.advance(c, sc, p, next, !p.Failed)
	}
	p.Line, p.State = sc.Lines[current(sc, p)].ID, next
	return v, s.store.SaveProgress(c.ID, sc.ID, p, nil, nil, s.now())
}

func (s *lesson) sceneReveal(c *story.Course, r *http.Request) (any, error) {
	req, err := readAnswer(r, false)
	if err != nil {
		return nil, err
	}
	sc, p, l, err := s.lineToAnswer(c, r, req.Item)
	if err != nil {
		return nil, err
	}
	if err := s.log(c, "scene", l.ID, "", "revealed"); err != nil {
		return nil, err
	}
	return map[string]string{"answer": l.Accept[0]}, s.advance(c, sc, p, p.Revealed(), false)
}

// advance ведёт историю дальше, а пройденная реплика становится карточкой повторения.
// firstTry: ответил сам и без ошибок. После лишнего вопроса сцена остаётся на той же реплике.
func (s *lesson) advance(c *story.Course, sc *story.Scene, p store.Progress, next suspicion.State, firstTry bool) error {
	l := currentLine(sc, p)
	to := store.Progress{Line: sc.Lines[current(sc, p)].ID, State: next}
	switch {
	case p.Asking != 0:
	case l.Next == "":
		to.Finished = true
	default:
		to.Line = l.Next
	}
	var lines []store.LineCard
	if p.Asking == 0 {
		lines = append(lines, store.LineCard{ID: l.ID, Line: review.NewLine(firstTry, s.now())})
	}
	return s.store.SaveProgress(c.ID, sc.ID, to, l.Words, lines, s.now())
}

func (s *lesson) sceneRestart(c *story.Course, r *http.Request) (any, error) {
	sc := c.Scene(r.PathValue("id"))
	if sc == nil {
		return nil, httpError{http.StatusNotFound, "Такой сцены нет."}
	}
	return struct{}{}, s.store.Restart(c.ID, sc.ID)
}

// reviewView - что повторить сейчас: слово или реплику. Сначала идут слова, из них собираются фразы.
type reviewView struct {
	Left int           `json:"left"`
	Next int64         `json:"next,omitempty"` // когда вернётся ближайшая карточка, если сейчас повторять нечего; секунды Unix
	Card *cardView     `json:"card,omitempty"`
	Line *lineCardView `json:"line,omitempty"`
}

// lineCardView - реплика на повторении. Чем выше ступень, тем меньше подсказки уходит в браузер.
type lineCardView struct {
	ID             string `json:"id"`
	Stage          string `json:"stage"`
	Scene          string `json:"scene"`
	Image          string `json:"image"`
	Speaker        string `json:"speaker"`
	NPC            string `json:"npc"`
	NPCTranslation string `json:"npcTranslation"`
	Task           string `json:"task,omitempty"`      // только на первой ступени
	Situation      string `json:"situation,omitempty"` // только на второй
	Failed         bool   `json:"failed"`              // на карточке уже ошиблись, но ещё не закончили её
}

type cardView struct {
	Word        string `json:"word"` // ключ, не сам ответ
	Translation string `json:"translation"`
	Scene       string `json:"scene"`
	Image       string `json:"image"`
	Speaker     string `json:"speaker"`
	NPC         string `json:"npc,omitempty"`
	Failed      bool   `json:"failed"` // как в lineCardView
}

// due - карточки, которые пора повторить. Слова, убранные из курса, пропускаем.
func (s *lesson) due(c *story.Course) ([]store.Card, error) {
	cards, err := s.store.Due(c.ID, s.now())
	return slices.DeleteFunc(cards, func(card store.Card) bool {
		_, ok := c.Words[card.Word]
		return !ok
	}), err
}

func (s *lesson) review(c *story.Course, _ *http.Request) (any, error) {
	cards, err := s.due(c)
	if err != nil {
		return nil, err
	}
	lines, err := s.dueLines(c)
	if err != nil {
		return nil, err
	}
	v := reviewView{Left: len(cards) + len(lines)}
	switch {
	case len(cards) > 0:
		v.Card = newCardView(c, cards[0])
	case len(lines) > 0:
		v.Line = newLineCardView(c, lines[0])
	default:
		next, err := s.store.NextDue(c.ID, s.now())
		if err != nil {
			return nil, err
		}
		if !next.IsZero() {
			v.Next = next.Unix()
		}
	}
	return v, nil
}

func newLineCardView(c *story.Course, card store.LineCard) *lineCardView {
	sc, l := c.Line(card.ID)
	v := &lineCardView{ID: l.ID, Stage: card.Stage.Name(), Scene: sc.Title, Image: sc.Image,
		Speaker: l.Speaker, NPC: l.NPC, NPCTranslation: l.NPCTranslation, Failed: card.Failed}
	switch card.Stage {
	case review.Translation:
		v.Task = l.Task
	case review.Situation:
		v.Situation = l.Situation
	}
	return v
}

// dueLines - реплики, которые пора повторить. Убранные из курса пропускаем.
func (s *lesson) dueLines(c *story.Course) ([]store.LineCard, error) {
	cards, err := s.store.DueLines(c.ID, s.now())
	return slices.DeleteFunc(cards, func(card store.LineCard) bool {
		_, l := c.Line(card.ID)
		return l == nil
	}), err
}

func (s *lesson) dueLine(c *story.Course, id string) (store.LineCard, *story.Line, error) {
	cards, err := s.dueLines(c)
	if err != nil {
		return store.LineCard{}, nil, err
	}
	for _, card := range cards {
		if card.ID == id {
			_, l := c.Line(id)
			return card, l, nil
		}
	}
	return store.LineCard{}, nil, httpError{http.StatusConflict, "Эта реплика уже повторена. Обнови страницу."}
}

func (s *lesson) lineAnswer(c *story.Course, r *http.Request) (any, error) {
	req, err := readAnswer(r, true)
	if err != nil {
		return nil, err
	}
	card, l, err := s.dueLine(c, req.Item)
	if err != nil {
		return nil, err
	}
	v := answerView{Result: l.Check(req.Text, c.Foreign)}
	if v.Verdict == check.Correct {
		v.accepted(*l, req.Text)
	}
	if err := s.log(c, "line_"+card.Stage.Name(), l.ID, req.Text, string(v.Verdict)); err != nil {
		return nil, err
	}
	card.Line = card.Answered(v.Verdict, s.now())
	if v.Verdict == check.Correct {
		v.Due = card.FSRS.Due.Unix()
	}
	return v, s.store.SaveLine(c.ID, card)
}

func (s *lesson) lineReveal(c *story.Course, r *http.Request) (any, error) {
	req, err := readAnswer(r, false)
	if err != nil {
		return nil, err
	}
	card, l, err := s.dueLine(c, req.Item)
	if err != nil {
		return nil, err
	}
	if err := s.log(c, "line_"+card.Stage.Name(), l.ID, "", "revealed"); err != nil {
		return nil, err
	}
	card.Line = card.Revealed(s.now())
	return answerView{Answer: l.Accept[0], Due: card.FSRS.Due.Unix()}, s.store.SaveLine(c.ID, card)
}

// newCardView напоминает, где слово встретилось. Реплику с самим ответом внутри не показываем.
func newCardView(c *story.Course, card store.Card) *cardView {
	key := card.Word
	w := c.Words[key]
	v := &cardView{Word: key, Translation: w.Translation, Failed: card.Failed}
	sc, l := firstUse(c, key)
	if l == nil {
		return v
	}
	v.Scene, v.Image, v.Speaker = sc.Title, sc.Image, l.Speaker
	npc := " " + strings.Join(check.Words(l.NPC), " ") + " "
	leaks := slices.ContainsFunc(w.Accept(), func(a string) bool {
		return strings.Contains(npc, " "+strings.Join(check.Words(a), " ")+" ")
	})
	if !leaks {
		v.NPC = l.NPC
	}
	return v
}

// firstUse - первая реплика истории с этим словом.
func firstUse(c *story.Course, word string) (*story.Scene, *story.Line) {
	for _, sc := range c.Scenes {
		for i := range sc.Lines {
			if slices.Contains(sc.Lines[i].Words, word) {
				return sc, &sc.Lines[i]
			}
		}
	}
	return nil, nil
}

// wordView - слово в списке «Слова». Ответы здесь видны: это словарь того, что человек уже встретил.
type wordView struct {
	Text        string `json:"text"`
	Translation string `json:"translation"`
	Scene       string `json:"scene"` // id сцены, где слово встретилось
	Title       string `json:"title"`
	Image       string `json:"image"`
	Speaker     string `json:"speaker"`
	Phrase      string `json:"phrase"` // ответ с этим словом
	Trap        string `json:"trap,omitempty"`
	Due         int64  `json:"due"`  // когда вернётся, секунды Unix
	Hard        bool   `json:"hard"` // забывал при повторении
}

func (s *lesson) words(c *story.Course, _ *http.Request) (any, error) {
	cards, err := s.store.Cards(c.ID)
	if err != nil {
		return nil, err
	}
	views := []wordView{}
	for _, card := range cards {
		w, ok := c.Words[card.Word]
		sc, l := firstUse(c, card.Word)
		if !ok || l == nil { // слово могли убрать из курса
			continue
		}
		v := wordView{Text: w.Text, Translation: w.Translation, Scene: sc.ID, Title: sc.Title, Image: sc.Image,
			Speaker: l.Speaker, Phrase: l.Accept[0], Due: card.FSRS.Due.Unix(), Hard: card.Failed || forgotten(card.FSRS)}
		if len(w.Traps) > 0 {
			v.Trap = w.Traps[slices.Min(slices.Collect(maps.Keys(w.Traps)))]
		}
		views = append(views, v)
	}
	return views, nil
}

// forgotten: последний раз слово не вспомнили. Вспомнил с первой попытки - оно больше не трудное.
func forgotten(card review.Card) bool {
	return card.Reps > 0 && card.ScheduledDays <= 1
}

func (s *lesson) dueCard(c *story.Course, word string) (store.Card, error) {
	cards, err := s.due(c)
	if err != nil {
		return store.Card{}, err
	}
	for _, card := range cards {
		if card.Word == word {
			return card, nil
		}
	}
	return store.Card{}, httpError{http.StatusConflict, "Это слово уже повторено. Обнови страницу."}
}

func (s *lesson) reviewAnswer(c *story.Course, r *http.Request) (any, error) {
	req, err := readAnswer(r, true)
	if err != nil {
		return nil, err
	}
	card, err := s.dueCard(c, req.Item)
	if err != nil {
		return nil, err
	}
	w := c.Words[card.Word]
	v := answerView{Result: check.Answer(req.Text, w.Accept(), w.Traps, c.Foreign)}
	if err := s.log(c, "review", card.Word, req.Text, string(v.Verdict)); err != nil {
		return nil, err
	}
	switch v.Verdict {
	case check.Correct:
		v.Answer = w.Text
		v.Due, err = s.grade(c, card, !card.Failed)
	case check.Typo:
		// Слово вспомнил, просто промахнулся по клавише.
	default:
		card.Failed = true
		err = s.store.SaveCard(c.ID, card)
	}
	return v, err
}

func (s *lesson) reviewReveal(c *story.Course, r *http.Request) (any, error) {
	req, err := readAnswer(r, false)
	if err != nil {
		return nil, err
	}
	card, err := s.dueCard(c, req.Item)
	if err != nil {
		return nil, err
	}
	if err := s.log(c, "review", card.Word, "", "revealed"); err != nil {
		return nil, err
	}
	due, err := s.grade(c, card, false)
	return answerView{Answer: c.Words[card.Word].Text, Due: due}, err
}

// grade переносит слово и говорит, когда оно вернётся.
func (s *lesson) grade(c *story.Course, card store.Card, remembered bool) (int64, error) {
	card.FSRS = review.Grade(card.FSRS, remembered, s.now())
	card.Failed = false
	return card.FSRS.Due.Unix(), s.store.SaveCard(c.ID, card)
}

func (s *lesson) log(c *story.Course, kind, item, text, verdict string) error {
	return s.store.LogAnswer(store.Answer{Course: c.ID, Kind: kind, Item: item, Text: text, Verdict: verdict, At: s.now()})
}
