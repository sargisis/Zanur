package web

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/netip"
	"os"
	"strings"
	"testing"
	"time"

	"golang.org/x/crypto/bcrypt"
)

func TestMain(m *testing.M) {
	passwordCost = bcrypt.MinCost // настоящий хеш нарочно медленный
	os.Exit(m.Run())
}

func account(email, password string) string {
	b, _ := json.Marshal(credentials{email, password})
	return string(b)
}

func (c *client) want(code int, method, path, body string) string {
	c.t.Helper()
	got, text := c.api(method, path, body)
	if got != code {
		c.t.Fatalf("%s %s: %d вместо %d: %s", method, path, got, code, text)
	}
	return text
}

// Двое проходят один курс и не видят прогресс друг друга.
func TestUsersDoNotShareProgress(t *testing.T) {
	first := newClient(t)
	second := &client{t: t, h: first.h}
	second.want(200, "POST", "/api/register", account("second@example.com", "другой пароль"))

	const scene = "/en-ru/scenes/s0"
	call[answerView](first, "POST", scene+"/answer", answer("s0_01", "some bread"))
	if h := call[homeView](first, "GET", "/en-ru/home", ""); h.Due != 1 || !h.Scenes[0].Finished {
		t.Fatalf("первый: %+v", h)
	}
	if h := call[homeView](second, "GET", "/en-ru/home", ""); h.Due != 0 || h.Scenes[0].Started {
		t.Errorf("второй видит чужое: %+v", h)
	}
	if v := call[sceneView](second, "GET", scene, ""); len(v.Line.NewWords) != 1 {
		t.Errorf("слово второму уже знакомо: %+v", v.Line)
	}
	second.want(409, "POST", "/api/courses/en-ru/review/answer", answer("bread", "bread"))

	// Второй ошибся и начал заново, у первого всё осталось.
	call[answerView](second, "POST", scene+"/answer", answer("s0_01", "хлеб"))
	call[struct{}](second, "POST", scene+"/restart", "")
	if h := call[homeView](first, "GET", "/en-ru/home", ""); h.Due != 1 || !h.Scenes[0].Finished {
		t.Errorf("прогресс первого испорчен: %+v", h)
	}
}

func TestLoginAndLogout(t *testing.T) {
	c := newClient(t)
	old := c.cookie
	if !old.HttpOnly || old.SameSite != http.SameSiteLaxMode || !old.Secure {
		t.Errorf("cookie: %+v", old)
	}
	if me := c.want(200, "GET", "/api/me", ""); !strings.Contains(me, "test@example.com") || strings.Contains(me, "$2") {
		t.Errorf("кто я: %s", me)
	}
	c.want(200, "POST", "/api/logout", "")
	if c.cookie != nil {
		t.Error("cookie осталась")
	}
	c.cookie = old // сессии больше нет и на сервере
	c.want(401, "GET", "/api/me", "")
	c.cookie = nil

	// Неизвестная почта и неверный пароль отвечают одинаково.
	wrong := c.want(401, "POST", "/api/login", account("test@example.com", "не тот пароль"))
	if unknown := c.want(401, "POST", "/api/login", account("nobody@example.com", "не тот пароль")); unknown != wrong {
		t.Errorf("ответы отличаются: %s и %s", wrong, unknown)
	}
	c.want(200, "POST", "/api/login", account(" Test@Example.com ", "длинный пароль"))
	c.want(200, "GET", "/api/me", "")
}

func TestNothingWorksWithoutLogin(t *testing.T) {
	c := newClient(t)
	c.cookie = nil
	for _, r := range [][2]string{
		{"GET", "/api/me"}, {"GET", "/api/courses"},
		{"GET", "/api/courses/uk-ru/home"}, {"GET", "/api/courses/nope/home"},
		{"GET", "/api/courses/uk-ru/scenes/s0"}, {"POST", "/api/courses/uk-ru/scenes/s0/answer"},
		{"POST", "/api/courses/uk-ru/scenes/s0/reveal"}, {"POST", "/api/courses/uk-ru/scenes/s0/restart"},
		{"GET", "/api/courses/uk-ru/review"}, {"POST", "/api/courses/uk-ru/review/answer"},
		{"POST", "/api/courses/uk-ru/review/reveal"}, {"POST", "/api/courses/uk-ru/review/lines/answer"},
		{"POST", "/api/courses/uk-ru/review/lines/reveal"},
	} {
		c.want(401, r[0], r[1], "{}")
	}
	c.want(200, "POST", "/api/logout", "")
}

func TestBadRegistration(t *testing.T) {
	c := newClient(t)
	for _, tt := range []struct {
		email, password string
		code            int
	}{
		{"", "длинный пароль", 400},
		{"почта", "длинный пароль", 400},
		{"Имя <a@example.com>", "длинный пароль", 400},
		{"a@example.com", "семь777", 400},
		{"a@example.com", strings.Repeat("я", 37), 400},
		{"TEST@example.com", "длинный пароль", 409},
		{"a@example.com", strings.Repeat("я", 36), 200},
		{"b@example.com", "восемь88", 200},
	} {
		if code, body := c.api("POST", "/api/register", account(tt.email, tt.password)); code != tt.code {
			t.Errorf("%q, %q: %d вместо %d: %s", tt.email, tt.password, code, tt.code, body)
		}
	}
	c.want(400, "POST", "/api/register", "{")
}

// После 10 неудач даже верный пароль не принимаем, через 15 минут можно снова.
func TestTooManyAttempts(t *testing.T) {
	c := newClient(t)
	for range perEmail {
		c.want(401, "POST", "/api/login", account("test@example.com", "подбор"))
	}
	c.want(429, "POST", "/api/login", account("test@example.com", "длинный пароль"))
	c.now = c.now.Add(limitWindow)
	c.want(200, "POST", "/api/login", account("test@example.com", "длинный пароль"))

	// Удачный вход обнуляет счёт по почте, но не по адресу.
	for range perAddress - 1 {
		c.want(200, "POST", "/api/login", account("test@example.com", "длинный пароль"))
	}
	c.want(429, "POST", "/api/login", account("other@example.com", "подбор"))
	c.want(429, "POST", "/api/register", account("other@example.com", "длинный пароль"))
	c.want(200, "GET", "/api/me", "") // кто уже вошёл, тому это не мешает
}

// Кто заходит, у того сессия продлевается. Кто пропал на 90 дней, входит заново.
func TestSessionLife(t *testing.T) {
	c := newClient(t)
	for range 3 {
		c.now = c.now.AddDate(0, 0, 60)
		c.want(200, "GET", "/api/me", "")
	}
	c.now = c.now.AddDate(0, 0, 90)
	c.want(401, "GET", "/api/me", "")
}

// Чужой сайт не может войти или выйти за человека, а на localhost и в домашней сети cookie работает без HTTPS.
func TestBrowserRules(t *testing.T) {
	c := newClient(t)
	send := func(host, site string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "/api/login", strings.NewReader(account("test@example.com", "длинный пароль")))
		r.Host = host
		r.Header.Set("Sec-Fetch-Site", site)
		w := httptest.NewRecorder()
		c.h.ServeHTTP(w, r)
		return w
	}
	if w := send("example.com", "cross-site"); w.Code != http.StatusForbidden {
		t.Errorf("чужой сайт: %d", w.Code)
	}
	for host, secure := range map[string]bool{"example.com": true, "localhost:5173": false, "127.0.0.1:8080": false,
		"192.168.1.5:8080": false, "8.8.8.8:8080": true, "192.168.1.1.example.com": true} {
		if cookies := send(host, "same-origin").Result().Cookies(); len(cookies) != 1 || cookies[0].Secure != secure {
			t.Errorf("%s: %+v", host, cookies)
		}
	}
}

// Один аккаунт не может забить базу ответами, остальным это не мешает.
func TestAnswerFlood(t *testing.T) {
	c := newClient(t)
	other := &client{t: t, h: c.h}
	other.want(200, "POST", "/api/register", account("other@example.com", "длинный пароль"))

	const path = "/api/courses/en-ru/scenes/s0/answer"
	for range perUser {
		c.want(200, "POST", path, answer("s0_01", "water"))
	}
	c.want(429, "POST", path, answer("s0_01", "water"))
	c.want(200, "GET", "/api/courses/en-ru/home", "")
	other.want(200, "POST", path, answer("s0_01", "water"))
	c.now = c.now.Add(limitWindow)
	c.want(200, "POST", path, answer("s0_01", "water"))
}

// Пока все места заняты, пароль ждёт очереди, а потом получает отказ. Освободилось место - проверяем.
func TestPasswordQueue(t *testing.T) {
	defer func(d time.Duration) { hashWait = d }(hashWait)
	hashWait = 10 * time.Millisecond
	s := &server{hashing: make(chan struct{}, 1)}
	s.hashing <- struct{}{}
	done := false
	work := func() error { done = true; return nil }
	if err := s.hash(context.Background(), work); err != errBusy || done {
		t.Errorf("без места: %v, проверили: %v", err, done)
	}
	<-s.hashing
	if err := s.hash(context.Background(), work); err != nil || !done || len(s.hashing) != 0 {
		t.Errorf("место есть: %v, проверили: %v, занято: %d", err, done, len(s.hashing))
	}
}

// Выход с выдуманной cookie доходит до базы, поэтому и у него есть предел. Входу он не мешает.
func TestLogoutFlood(t *testing.T) {
	c := newClient(t)
	real := c.cookie
	for range perAddress {
		c.cookie = &http.Cookie{Name: cookieName, Value: "made-up"}
		c.want(200, "POST", "/api/logout", "")
	}
	c.cookie = real
	c.want(429, "POST", "/api/logout", "")
	c.want(200, "GET", "/api/me", "") // сессия жива, раз выйти не дали
	c.want(200, "POST", "/api/login", account("test@example.com", "длинный пароль"))
	c.now = c.now.Add(limitWindow)
	c.want(200, "POST", "/api/logout", "")
	c.want(401, "GET", "/api/me", "")
}

func TestDeleteAccount(t *testing.T) {
	c := newClient(t)
	other := &client{t: t, h: c.h}
	other.want(200, "POST", "/api/register", account("other@example.com", "другой пароль"))
	phone := &client{t: t, h: c.h}
	phone.want(200, "POST", "/api/login", account("test@example.com", "длинный пароль"))
	for _, who := range []*client{c, other} {
		call[answerView](who, "POST", "/en-ru/scenes/s0/answer", answer("s0_01", "some bread"))
	}

	const path = "/api/account/delete"
	(&client{t: t, h: c.h}).want(401, "POST", path, account("test@example.com", "длинный пароль")) // без входа
	c.want(403, "POST", path, account("", "другой пароль"))
	c.want(403, "POST", path, account("other@example.com", "другой пароль")) // чужая почта и пароль не помогут
	if h := call[homeView](c, "GET", "/en-ru/home", ""); h.Due != 1 {
		t.Fatalf("неверный пароль что-то удалил: %+v", h)
	}

	c.want(200, "POST", path, account("", "длинный пароль"))
	if c.cookie != nil {
		t.Error("cookie осталась")
	}
	phone.want(401, "GET", "/api/me", "") // вход на другом устройстве тоже кончился
	c.want(401, "POST", "/api/login", account("test@example.com", "длинный пароль"))
	if h := call[homeView](other, "GET", "/en-ru/home", ""); h.Due != 1 || !h.Scenes[0].Finished {
		t.Errorf("задело другого человека: %+v", h)
	}

	c.want(200, "POST", "/api/register", account("test@example.com", "новый пароль"))
	if h := call[homeView](c, "GET", "/en-ru/home", ""); h.Due != 0 || h.Scenes[0].Started {
		t.Errorf("новому аккаунту достался старый прогресс: %+v", h)
	}
}

// Подбирать пароль на удалении нельзя, как и на входе: счёт у них общий.
func TestDeleteAttempts(t *testing.T) {
	c := newClient(t)
	for range perEmail {
		c.want(403, "POST", "/api/account/delete", account("", "не тот пароль"))
	}
	c.want(429, "POST", "/api/account/delete", account("", "длинный пароль"))
	(&client{t: t, h: c.h}).want(429, "POST", "/api/login", account("test@example.com", "длинный пароль"))
}

func TestBehindProxy(t *testing.T) {
	var got string
	h := BehindProxy(netip.MustParseAddr("127.0.0.1"), http.HandlerFunc(func(_ http.ResponseWriter, r *http.Request) { got = address(r) }))
	for _, c := range []struct {
		name, remote string
		forwarded    []string
		want         string
	}{
		{"прокси назвал человека", "127.0.0.1:5000", []string{"203.0.113.7"}, "203.0.113.7"},
		{"человек приписал себе чужой адрес", "127.0.0.1:5000", []string{"1.1.1.1, 203.0.113.7"}, "203.0.113.7"},
		{"два заголовка", "127.0.0.1:5000", []string{"1.1.1.1", "203.0.113.7"}, "203.0.113.7"},
		{"пришёл мимо прокси", "198.51.100.9:5000", []string{"1.1.1.1"}, "198.51.100.9"},
		{"заголовка нет", "127.0.0.1:5000", nil, "127.0.0.1"},
		{"в заголовке мусор", "127.0.0.1:5000", []string{"привет"}, "127.0.0.1"},
		{"IPv6", "[::1]:5000", []string{"203.0.113.7"}, "::1"},
		{"человек на IPv6", "127.0.0.1:5000", []string{"2001:db8::1"}, "2001:db8::1"},
	} {
		r := httptest.NewRequest("GET", "/", nil)
		r.RemoteAddr = c.remote
		for _, v := range c.forwarded {
			r.Header.Add("X-Forwarded-For", v)
		}
		h.ServeHTTP(httptest.NewRecorder(), r)
		if got != c.want {
			t.Errorf("%s: %s, ждали %s", c.name, got, c.want)
		}
	}
}
