// Package story загружает курсы и проверяет их при запуске,
// чтобы ошибка в контенте не всплыла посреди урока.
package story

import (
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"regexp"
	"slices"
	"strings"

	"zanur/internal/check"
	"zanur/internal/suspicion"
)

type Course struct {
	ID       string             `json:"id"`     // совпадает с именем папки
	Target   string             `json:"target"` // какой язык учат
	Native   string             `json:"native"` // на каком подсказки
	Name     string             `json:"name"`
	About    string             `json:"about"`
	Keys     []string           `json:"keys"`  // буквы, которых нет на родной раскладке
	Voice    string             `json:"voice"` // модель распознавания речи: файл в frontend/public/voice без .bin. Может не быть
	Hero     Hero               `json:"hero"`
	Chapters []Chapter          `json:"chapters"` // главы на карте. Может не быть
	Soon     []Soon             `json:"soon"`     // станции, для которых сцены ещё нет, по порядку истории
	Foreign  check.ForeignRules `json:"foreign"`
	Words    map[string]Word    `json:"words"`
	Sounds   []Sound            `json:"sounds"` // подсказки по произношению, важные первыми
	SceneIDs []string           `json:"scenes"`
	Forms    []Form             `json:"forms"` // как о человеке говорить, первая - основная. Может не быть
	Scenes   []*Scene           `json:"-"`
	other    map[string]*Course // тот же курс для остальных форм
}

// Размер рисунка карты, map.svg в папке курса. В этих координатах стоят станции.
const mapWidth, mapHeight = 1440, 2500

// Point - место станции на карте: середина верхнего края подписи.
type Point struct {
	X int `json:"x"`
	Y int `json:"y"`
}

func (p Point) onMap() bool { return p.X > 0 && p.X < mapWidth && p.Y > 0 && p.Y < mapHeight }

// Soon - станция, которая ещё строится: сцены для неё нет.
type Soon struct {
	ID     string `json:"id"` // id будущей сцены
	Title  string `json:"title"`
	Teaser string `json:"teaser"` // что сказать, когда всё до неё пройдено. Может не быть
	Map    Point  `json:"map"`
}

// Chapter - глава: какие станции в неё входят, вместе с будущими.
type Chapter struct {
	Title  string   `json:"title"`
	Map    Point    `json:"map"`
	Scenes []string `json:"scenes"`
}

// Chapter - номер главы, в которую входит сцена, с 0. Глав у курса может не быть, тогда всё в нулевой.
func (c *Course) Chapter(scene string) int {
	return max(slices.IndexFunc(c.Chapters, func(ch Chapter) bool { return slices.Contains(ch.Scenes, scene) }), 0)
}

// Hero - чужие документы, под которыми живёт человек. Их показывает итог сцены.
type Hero struct {
	Name     string `json:"name"`
	Job      string `json:"job"`
	City     string `json:"city"`
	Portrait string `json:"portrait"` // имя файла в frontend/public/scenes/<курс> без .svg
}

// Sound - трудный звук: что делать языком, губами и горлом.
type Sound struct {
	Letter string   `json:"letter"`
	Hint   string   `json:"hint"`
	Words  []string `json:"words"` // слова из основных ответов, в которых он хорошо слышен
}

type Word struct {
	Text        string            `json:"text"`
	Translation string            `json:"translation"`
	Also        []string          `json:"also"`
	Traps       map[string]string `json:"traps"` // ловушки при повторении этого слова
}

// Accept - все ответы, верные при повторении.
func (w Word) Accept() []string { return append([]string{w.Text}, w.Also...) }

type Scene struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Image  string `json:"image"`  // имя файла в frontend/public/scenes/<курс> без .svg
	Home   bool   `json:"home"`   // герой среди своих: подозрения нет, ошибка ничего не портит
	Live   bool   `json:"live"`   // у рисунка есть живая версия, <image>.live.svg
	Map    *Point `json:"map"`    // нет, пока станция не нарисована: в сцену попадают из карточки
	Teaser string `json:"teaser"` // пара слов о сцене на карте
	Intro  string `json:"intro"`
	Ending string `json:"ending"`
	// Believed - последняя фраза персонажа, если он поверил. Звучит перед развязкой.
	Believed Reaction `json:"believed"`
	// Итог сцены: что человек теперь умеет (продолжает «Теперь ты можешь...») и задание вне приложения.
	Skills   string `json:"skills"`
	Practice string `json:"practice"`
	Lines    []Line `json:"lines"` // после загрузки стоят в порядке next
	// Pressure - лишние неудобные вопросы: чем выше подозрение, тем они прямее. Может не быть.
	Pressure []Question `json:"pressure"`
}

// Question - обычная реплика, но задают её, когда подозрение поднялось до Level.
type Question struct {
	Level int `json:"level"`
	Line
}

type Line struct {
	ID             string            `json:"id"`
	Speaker        string            `json:"speaker"`
	NPC            string            `json:"npc"`
	NPCTranslation string            `json:"npcTranslation"`
	Task           string            `json:"task"`
	Situation      string            `json:"situation"` // та же мысль без готовой фразы, для повторения
	Accept         []string          `json:"accept"`
	Traps          map[string]string `json:"traps"`
	Words          []string          `json:"words"`
	ExtraTiles     []string          `json:"extraTiles"` // лишние плитки, среди них ловушки
	Next           string            `json:"next"`
	Name           bool              `json:"name"` // человек называет своё настоящее имя: в Accept только начало фразы
	// Reactions - что ответит персонаж на слово-ловушку. Ключ - слово из Traps.
	Reactions map[string]Reaction `json:"reactions"`
	// Sound - подсказка по произношению к основному ответу. Расставляет placeSounds, может не быть.
	Sound *Sound `json:"-"`
}

// NameIn достаёт имя из ответа: "Мене звати Саргіс" или просто "Саргіс". Пусто - имени в ответе нет.
func (l Line) NameIn(text string) string {
	got := check.Split(text)
	for _, start := range l.Accept {
		n := len(check.Words(start))
		if len(got) > n && slices.Equal(check.Words(strings.Join(got[:n], " ")), check.Words(start)) {
			got = got[n:]
			break
		}
		if slices.Equal(check.Words(text), check.Words(start)) {
			return "" // начал фразу, а имя не сказал
		}
	}
	if len(got) == 0 || len(got) > 2 { // имя или имя с фамилией
		return ""
	}
	return strings.Join(got, " ")
}

type Reaction struct {
	NPC            string `json:"npc"`
	NPCTranslation string `json:"npcTranslation"`
}

// Check проверяет ответ на реплику. Если ловушек в ответе несколько,
// важнее та, на которую у персонажа есть реакция: в «одну неділю» это «неділю».
func (l Line) Check(text string, foreign check.ForeignRules) check.Result {
	if l.Name {
		// Имя может быть любым, даже с буквами родного языка. Но «да» и «нет» - не имена.
		name := l.NameIn(text)
		if name == "" {
			return check.Answer(text, nil, l.Traps, foreign)
		}
		r := check.Answer(name, nil, l.Traps, check.ForeignRules{Words: foreign.Words})
		if r.Verdict == check.Wrong {
			r.Verdict = check.Correct
		}
		return r
	}
	r := check.Answer(text, l.Accept, l.Traps, foreign)
	if r.Verdict != check.Trap {
		return r
	}
	reactive := map[string]string{}
	for word := range l.Reactions {
		reactive[word] = l.Traps[word]
	}
	if main := check.Answer(text, l.Accept, reactive, foreign); main.Verdict == check.Trap {
		return main
	}
	return r
}

var imageName = regexp.MustCompile(`^[a-z0-9_-]+$`)

// AnswerTiles - слова основного ответа. Первое пишем с маленькой буквы:
// заглавная подсказала бы, с чего начинать. Имена в середине остаются как есть.
func (l Line) AnswerTiles() []string {
	tiles := check.Split(l.Accept[0])
	tiles[0] = strings.ToLower(tiles[0])
	return tiles
}

func (c *Course) Scene(id string) *Scene {
	for _, s := range c.Scenes {
		if s.ID == id {
			return s
		}
	}
	return nil
}

// Question - лишний вопрос для этого деления шкалы или nil.
func (s *Scene) Question(level int) *Question {
	for i := range s.Pressure {
		if s.Pressure[i].Level == level {
			return &s.Pressure[i]
		}
	}
	return nil
}

// QuestionLevels - деления шкалы, на которых у сцены есть лишние вопросы.
func (s *Scene) QuestionLevels() []int {
	var levels []int
	for _, q := range s.Pressure {
		levels = append(levels, q.Level)
	}
	return levels
}

// Line находит реплику курса и её сцену. Лишние вопросы не ищет: их не повторяют.
func (c *Course) Line(id string) (*Scene, *Line) {
	for _, s := range c.Scenes {
		if i := s.Index(id); i >= 0 {
			return s, &s.Lines[i]
		}
	}
	return nil, nil
}

// Index - номер реплики в сцене или -1.
func (s *Scene) Index(lineID string) int {
	return slices.IndexFunc(s.Lines, func(l Line) bool { return l.ID == lineID })
}

// LoadAll загружает все курсы: каждая папка внутри dir - отдельный курс.
func LoadAll(dir string) ([]*Course, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	var courses []*Course
	for _, e := range entries {
		if !e.IsDir() {
			continue
		}
		c, err := Load(filepath.Join(dir, e.Name()))
		if err != nil {
			return nil, fmt.Errorf("курс %s: %w", e.Name(), err)
		}
		courses = append(courses, c)
	}
	if len(courses) == 0 {
		return nil, fmt.Errorf("в папке %s нет ни одного курса", dir)
	}
	return courses, nil
}

func Load(dir string) (*Course, error) {
	c, err := load(dir, "")
	if err != nil {
		return nil, err
	}
	for _, name := range append([]string{"pack"}, c.SceneIDs...) {
		used, err := formNames(filepath.Join(dir, name+".json"))
		if err != nil {
			return nil, err
		}
		for _, form := range used {
			if !c.HasForm(form) || form == c.Forms[0].ID {
				return nil, fmt.Errorf("%s.json: в \"as\" форма %q, а в pack.json среди других форм её нет", name, form)
			}
		}
	}
	return c, c.loadForms(dir)
}

// load читает и проверяет курс для одной формы. Пусто - основная.
func load(dir, form string) (*Course, error) {
	c := &Course{}
	if err := readJSON(filepath.Join(dir, "pack.json"), form, c); err != nil {
		return nil, err
	}
	if c.ID != filepath.Base(dir) {
		return nil, fmt.Errorf("в pack.json id %q, а папка называется %q", c.ID, filepath.Base(dir))
	}
	for _, id := range c.SceneIDs {
		s := &Scene{}
		if err := readJSON(filepath.Join(dir, id+".json"), form, s); err != nil {
			return nil, err
		}
		if s.ID != id {
			return nil, fmt.Errorf("в %s.json указан id %q", id, s.ID)
		}
		c.Scenes = append(c.Scenes, s)
	}
	if err := c.expandForms(); err != nil {
		return nil, err
	}
	if err := validate(c); err != nil {
		return nil, err
	}
	if err := c.placeSounds(); err != nil {
		return nil, err
	}
	return c, nil
}

// expandForms раскрывает ключи вида "неделя, неделю, недели": у каждой формы слова та же подсказка.
// Формы перечисляем вручную: по общей основе можно зацепить верное слово.
func (c *Course) expandForms() error {
	var errs []error
	expand := func(where string, m map[string]string) map[string]string {
		forms := map[string]string{}
		for key, hint := range m {
			for _, form := range splitForms(key) {
				if _, ok := forms[form]; ok {
					errs = append(errs, fmt.Errorf("%s: слово %q указано дважды", where, form))
				}
				forms[form] = hint
			}
		}
		return forms
	}
	line := func(l *Line) {
		// Реакция на одну форму слова годится и для остальных из того же ключа.
		reactions := maps.Clone(l.Reactions)
		for key := range l.Traps {
			forms := splitForms(key)
			for _, named := range forms {
				r, ok := l.Reactions[named]
				if !ok {
					continue
				}
				for _, form := range forms {
					if _, own := l.Reactions[form]; !own {
						reactions[form] = r
					}
				}
				break
			}
		}
		l.Reactions = reactions
		l.Traps = expand("реплика "+l.ID, l.Traps)
	}

	c.Foreign.Words = expand("pack.json, foreign", c.Foreign.Words)
	for key, w := range c.Words {
		w.Traps = expand("слово "+key, w.Traps)
		c.Words[key] = w
	}
	for _, s := range c.Scenes {
		for i := range s.Lines {
			line(&s.Lines[i])
		}
		for i := range s.Pressure {
			line(&s.Pressure[i].Line)
		}
	}
	return errors.Join(errs...)
}

func splitForms(key string) []string {
	forms := strings.Split(key, ",")
	for i := range forms {
		forms[i] = strings.TrimSpace(forms[i])
	}
	return forms
}

// placeSounds даёт каждому звуку первую реплику курса, где он есть в основном ответе.
// На одну реплику приходится не больше одной подсказки: занятое место звук пропускает.
func (c *Course) placeSounds() error {
	var errs []error
	for i := range c.Sounds {
		if !c.placeSound(&c.Sounds[i]) {
			errs = append(errs, fmt.Errorf("звук %q: нет свободной реплики, где в основном ответе есть слово из words", c.Sounds[i].Letter))
		}
	}
	return errors.Join(errs...)
}

func (c *Course) placeSound(sound *Sound) bool {
	for _, s := range c.Scenes {
		for i := range s.Lines {
			l := &s.Lines[i]
			if l.Sound == nil && slices.ContainsFunc(check.Words(l.Accept[0]), func(w string) bool {
				return slices.Contains(sound.Words, w)
			}) {
				l.Sound = sound
				return true
			}
		}
	}
	return false
}

// validate собирает все ошибки сразу, чтобы не чинить их по одной.
func validate(c *Course) error {
	var errs []error
	bad := func(format string, args ...any) { errs = append(errs, fmt.Errorf(format, args...)) }
	required := func(where string, fields map[string]string) {
		for name, value := range fields {
			if strings.TrimSpace(value) == "" {
				bad("%s: пустое поле %s", where, name)
			}
		}
	}
	traps := func(where string, m map[string]string) {
		for key, hint := range m {
			if w := check.Words(key); len(w) != 1 || w[0] != key {
				bad("%s: ловушка %q должна быть одним словом в нижнем регистре", where, key)
			}
			if hint == "" {
				bad("%s: у ловушки %q нет объяснения", where, key)
			}
		}
	}
	// Верный ответ не должен сам содержать ловушку или слово из родного языка.
	accept := func(where string, answers []string, m map[string]string) {
		for _, a := range answers {
			if len(check.Words(a)) == 0 {
				bad("%s: пустой вариант ответа", where)
			} else if r := check.Answer(a, nil, m, c.Foreign); r.Verdict != check.Wrong {
				bad("%s: в верном ответе %q слово %q помечено как %s", where, a, r.Word, r.Verdict)
			}
		}
	}

	required("pack.json", map[string]string{"target": c.Target, "native": c.Native, "name": c.Name, "about": c.About})
	if len(c.Forms) == 1 {
		bad("pack.json: форма одна, выбирать не из чего: добавь вторую или убери forms")
	}
	for i, f := range c.Forms {
		required("pack.json, forms", map[string]string{"id": f.ID, "name": f.Name, "example": f.Example})
		if slices.ContainsFunc(c.Forms[:i], func(g Form) bool { return g.ID == f.ID }) {
			bad("pack.json: форма %q указана дважды", f.ID)
		}
	}
	required("pack.json, hero", map[string]string{"name": c.Hero.Name, "job": c.Hero.Job, "city": c.Hero.City})
	if !imageName.MatchString(c.Hero.Portrait) {
		bad("pack.json: portrait %q - нужно имя файла без пути и .svg", c.Hero.Portrait)
	}
	stations := slices.Clone(c.SceneIDs) // все станции по порядку истории
	for _, s := range c.Soon {
		if strings.TrimSpace(s.ID) == "" || strings.TrimSpace(s.Title) == "" || !s.Map.onMap() {
			bad("pack.json: у станции %q в soon нужны id, title и место на карте %dx%d", s.ID, mapWidth, mapHeight)
		}
		stations = append(stations, s.ID)
	}
	if len(c.Chapters) > 0 {
		var listed []string
		for i, ch := range c.Chapters {
			if strings.TrimSpace(ch.Title) == "" || !ch.Map.onMap() {
				bad("pack.json: у главы %d нужны title и место на карте %dx%d", i+1, mapWidth, mapHeight)
			}
			listed = append(listed, ch.Scenes...)
		}
		if !slices.Equal(listed, stations) {
			bad("pack.json: в главах станции %v, а в scenes и soon %v", listed, stations)
		}
	}
	if c.Voice != "" && !imageName.MatchString(c.Voice) {
		bad("pack.json: voice %q должно быть именем файла без пути и расширения", c.Voice)
	}
	if len(c.Scenes) == 0 {
		bad("pack.json: нет сцен")
	}
	if c.Foreign.Letters != "" && c.Foreign.LettersHint == "" {
		bad("pack.json: у foreign.letters нет подсказки lettersHint")
	}
	traps("pack.json, foreign", c.Foreign.Words)
	for key, w := range c.Words {
		where := "слово " + key
		required(where, map[string]string{"text": w.Text, "translation": w.Translation})
		traps(where, w.Traps)
		accept(where, w.Accept(), w.Traps)
	}

	for i, snd := range c.Sounds {
		where := fmt.Sprintf("звук %d", i+1)
		required(where, map[string]string{"letter": snd.Letter, "hint": snd.Hint})
		for _, word := range snd.Words {
			if w := check.Words(word); len(w) != 1 || w[0] != word {
				bad("%s: %q в words должно быть одним словом в нижнем регистре", where, word)
			} else if snd.Letter != "" && !strings.Contains(word, snd.Letter) {
				bad("%s: в слове %q нет %q", where, word, snd.Letter)
			}
		}
	}

	used := map[string]bool{}
	seenScene := map[string]bool{}
	lineScene := map[string]string{} // id реплики -> сцена: по id реплику находят в повторении
	for _, s := range c.Scenes {
		if seenScene[s.ID] {
			bad("сцена %s указана дважды", s.ID)
		}
		seenScene[s.ID] = true
		required("сцена "+s.ID, map[string]string{"title": s.Title, "teaser": s.Teaser, "intro": s.Intro, "ending": s.Ending, "skills": s.Skills, "practice": s.Practice})
		required("сцена "+s.ID+", believed", map[string]string{"npc": s.Believed.NPC, "npcTranslation": s.Believed.NPCTranslation})
		if s.Map != nil && !s.Map.onMap() {
			bad("сцена %s: map %d, %d - нужно место на карте %dx%d", s.ID, s.Map.X, s.Map.Y, mapWidth, mapHeight)
		}
		if !imageName.MatchString(s.Image) {
			bad("сцена %s: image %q - нужно имя файла без пути и .svg", s.ID, s.Image)
		}
		if s.Home && len(s.Pressure) > 0 {
			bad("сцена %s: среди своих неудобных вопросов не задают, pressure не нужен", s.ID)
		}
		lines := slices.Clone(s.Lines)
		seenLevel := map[int]bool{}
		for _, q := range s.Pressure {
			if q.Level < suspicion.FirstQuestion || q.Level > suspicion.Max {
				bad("сцена %s: у вопроса %s level %d, а нужен от %d до %d", s.ID, q.ID, q.Level, suspicion.FirstQuestion, suspicion.Max)
			}
			if seenLevel[q.Level] {
				bad("сцена %s: на делении %d два вопроса", s.ID, q.Level)
			}
			seenLevel[q.Level] = true
			if q.Next != "" {
				bad("сцена %s: у pressure не бывает next, сцена продолжается с того же места", s.ID)
			}
			if slices.ContainsFunc(lines, func(l Line) bool { return l.ID == q.ID }) {
				bad("сцена %s: id %s у pressure уже занят", s.ID, q.ID)
			}
			lines = append(lines, q.Line)
		}
		for i, l := range lines {
			where := "реплика " + l.ID
			required(where, map[string]string{"id": l.ID, "speaker": l.Speaker, "npc": l.NPC,
				"npcTranslation": l.NPCTranslation, "task": l.Task})
			if other, ok := lineScene[l.ID]; ok && other != s.ID {
				bad("%s: такой id уже есть в сцене %s", where, other)
			}
			lineScene[l.ID] = s.ID
			switch {
			case i >= len(s.Lines):
				if l.Situation != "" {
					bad("%s: у pressure не бывает situation, этот вопрос не повторяют", where)
				}
			case strings.TrimSpace(l.Situation) == "":
				bad("%s: пустое поле situation", where)
			case strings.Contains(l.Situation, strings.TrimRight(l.Task, ".!?")):
				bad("%s: в situation целиком стоит task, а готовой фразы там быть не должно", where)
			}
			if len(l.Accept) == 0 {
				bad("%s: нет верных ответов", where)
			}
			traps(where, l.Traps)
			accept(where, l.Accept, l.Traps)
			for word, r := range l.Reactions {
				if _, ok := l.Traps[word]; !ok {
					bad("%s: реакция на %q, а такой ловушки в traps нет", where, word)
				}
				required(where+", реакция на "+word, map[string]string{"npc": r.NPC, "npcTranslation": r.NPCTranslation})
			}
			if l.Name && len(l.ExtraTiles) > 0 {
				bad("%s: своё имя из плиток не собрать, extraTiles не нужны", where)
			}
			if !l.Name && len(l.Accept) > 0 && len(check.Words(l.Accept[0])) > 0 {
				if err := l.checkTiles(); err != nil {
					bad("%s: %v", where, err)
				}
			}
			for _, key := range l.Words {
				if _, ok := c.Words[key]; !ok {
					bad("%s: слова %q нет в pack.json", where, key)
				}
				if i < len(s.Lines) { // лишний вопрос могут и не задать
					used[key] = true
				}
			}
		}
		if err := s.order(); err != nil {
			errs = append(errs, err)
		}
	}
	for key := range c.Words {
		if !used[key] {
			bad("слово %s не встречается ни в одной реплике", key)
		}
	}
	return errors.Join(errs...)
}

// checkTiles: лишняя плитка - одно слово, без повторов и не из самого ответа.
func (l Line) checkTiles() error {
	if len(l.ExtraTiles) == 0 {
		return errors.New("нет лишних плиток extraTiles")
	}
	seen := map[string]bool{}
	for _, t := range check.Words(l.Accept[0]) {
		seen[t] = true
	}
	for _, t := range l.ExtraTiles {
		w := check.Words(t)
		if len(w) != 1 || !strings.EqualFold(w[0], t) {
			return fmt.Errorf("плитка %q должна быть одним словом", t)
		}
		if seen[w[0]] {
			return fmt.Errorf("плитка %q повторяется или уже есть в ответе", t)
		}
		seen[w[0]] = true
	}
	return nil
}

// order расставляет реплики по next, начиная с первой в файле.
func (s *Scene) order() error {
	if len(s.Lines) == 0 {
		return fmt.Errorf("сцена %s: нет реплик", s.ID)
	}
	byID := map[string]Line{}
	for _, l := range s.Lines {
		if _, ok := byID[l.ID]; ok {
			return fmt.Errorf("сцена %s: реплика %s указана дважды", s.ID, l.ID)
		}
		byID[l.ID] = l
	}
	var ordered []Line
	for id := s.Lines[0].ID; id != ""; {
		l, ok := byID[id]
		if !ok {
			return fmt.Errorf("сцена %s: next ведёт на %q, такой реплики нет или она уже была", s.ID, id)
		}
		delete(byID, id)
		ordered = append(ordered, l)
		id = l.Next
	}
	for id := range byID {
		return fmt.Errorf("сцена %s: до реплики %s нельзя дойти", s.ID, id)
	}
	s.Lines = ordered
	return nil
}
