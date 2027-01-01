package web

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net"
	"net/http"
	"net/mail"
	"net/netip"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"

	"zanur/internal/store"
)

const (
	cookieName  = "session"
	sessionLife = 90 * 24 * time.Hour // можно вернуться через месяц и не входить заново

	minPassword = 8  // символов
	maxPassword = 72 // байт, больше bcrypt не принимает

	limitWindow = 15 * time.Minute
	perEmail    = 10  // попыток входа на одну почту
	perAddress  = 30  // попыток входа и регистрации с одного адреса, выходы считаются отдельно
	perUser     = 600 // ответов одного человека, живому столько не набрать

	maxHashing = 2 // паролей проверяем одновременно: bcrypt занимает процессор целиком
)

// passwordCost - сколько работы стоит один хеш: +1 удваивает время. Тесты берут самый дешёвый.
var passwordCost = 12

// hashWait - сколько ждать очереди на проверку пароля.
var hashWait = 5 * time.Second

var (
	errSignedOut = httpError{http.StatusUnauthorized, "Сначала войди."}
	errLogin     = httpError{http.StatusUnauthorized, "Почта или пароль не подходят."}
	errPassword  = httpError{http.StatusForbidden, "Пароль не подходит."}
	errTooMany   = httpError{http.StatusTooManyRequests, "Слишком много попыток. Попробуй через 15 минут."}
	errTooFast   = httpError{http.StatusTooManyRequests, "Слишком много ответов подряд. Вернись через 15 минут."}
	errBusy      = httpError{http.StatusServiceUnavailable, "Сейчас входит много людей. Попробуй через минуту."}
)

type credentials struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

type userView struct {
	Email string `json:"email"`
	Since int64  `json:"since"` // когда завёл аккаунт, секунды Unix: эта дата стоит в паспорте
}

func newUserView(u store.User) userView { return userView{u.Email, u.Created.Unix()} }

func readCredentials(r *http.Request) (credentials, error) {
	var c credentials
	if err := json.NewDecoder(r.Body).Decode(&c); err != nil {
		return c, httpError{http.StatusBadRequest, "Не удалось прочитать почту и пароль."}
	}
	c.Email = strings.ToLower(strings.TrimSpace(c.Email))
	return c, nil
}

func validEmail(email string) bool {
	a, err := mail.ParseAddress(email)
	return err == nil && a.Address == email && len(email) <= 254 // "Имя <a@b.c>" тоже разбирается, но это не почта
}

func (s *server) register(w http.ResponseWriter, r *http.Request) (any, error) {
	c, err := readCredentials(r)
	if err != nil {
		return nil, err
	}
	switch {
	case !validEmail(c.Email):
		return nil, httpError{http.StatusBadRequest, "Проверь почту: она должна быть вида имя@сайт.ру."}
	case utf8.RuneCountInString(c.Password) < minPassword:
		return nil, httpError{http.StatusBadRequest, "Пароль короткий. Нужно хотя бы 8 символов."}
	case len(c.Password) > maxPassword:
		return nil, httpError{http.StatusBadRequest, "Пароль слишком длинный. Помещается 72 латинские буквы или 36 русских."}
	}
	if !s.limit.allow("address "+address(r), perAddress, s.now()) {
		return nil, errTooMany
	}
	var hash []byte
	if err := s.hash(r.Context(), func() error {
		hash, err = bcrypt.GenerateFromPassword([]byte(c.Password), passwordCost)
		return err
	}); err != nil {
		return nil, err
	}
	u, err := s.store.AddUser(c.Email, string(hash), s.now())
	if errors.Is(err, store.ErrEmailTaken) {
		return nil, httpError{http.StatusConflict, "Эта почта уже зарегистрирована. Попробуй войти."}
	}
	if err != nil {
		return nil, err
	}
	return newUserView(u), s.startSession(w, r, u)
}

func (s *server) login(w http.ResponseWriter, r *http.Request) (any, error) {
	c, err := readCredentials(r)
	if err != nil {
		return nil, err
	}
	if !s.limit.allow("address "+address(r), perAddress, s.now()) || !s.limit.allow("email "+c.Email, perEmail, s.now()) {
		return nil, errTooMany
	}
	u, err := s.store.UserByEmail(c.Email)
	if err != nil {
		return nil, err
	}
	if err := s.hash(r.Context(), func() error {
		if u.ID == 0 {
			// Тратим столько же времени, сколько на настоящую проверку: иначе по скорости видно, есть ли такая почта.
			_, _ = bcrypt.GenerateFromPassword([]byte("нет такого"), passwordCost)
			return errLogin
		}
		if bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(c.Password)) != nil {
			return errLogin
		}
		return nil
	}); err != nil {
		return nil, err
	}
	s.limit.forget("email " + c.Email)
	return newUserView(u), s.startSession(w, r, u)
}

// deleteAccount просит пароль ещё раз: за открытым компьютером может сидеть кто-то другой.
func (s *server) deleteAccount(w http.ResponseWriter, r *http.Request) (any, error) {
	u, err := s.user(w, r)
	if err != nil {
		return nil, err
	}
	c, err := readCredentials(r) // почту не смотрим: удалить можно только себя
	if err != nil {
		return nil, err
	}
	// Счёт общий со входом, иначе здесь можно было бы подбирать пароль дальше.
	if !s.limit.allow("email "+u.Email, perEmail, s.now()) {
		return nil, errTooMany
	}
	if err := s.hash(r.Context(), func() error {
		if bcrypt.CompareHashAndPassword([]byte(u.Password), []byte(c.Password)) != nil {
			return errPassword
		}
		return nil
	}); err != nil {
		return nil, err
	}
	if err := s.store.DeleteUser(u.ID); err != nil {
		return nil, err
	}
	s.limit.forget("email " + u.Email)
	setCookie(w, r, "", -1)
	return struct{}{}, nil
}

// hash пускает к паролям не больше maxHashing запросов сразу, остальные ждут очереди.
// Иначе толпа на входе заняла бы весь процессор, и занятия встали бы у всех.
func (s *server) hash(ctx context.Context, work func() error) error {
	ctx, cancel := context.WithTimeout(ctx, hashWait)
	defer cancel()
	select {
	case s.hashing <- struct{}{}:
		defer func() { <-s.hashing }()
		return work()
	case <-ctx.Done():
		return errBusy
	}
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) (any, error) {
	if c, err := r.Cookie(cookieName); err == nil {
		// Cookie может быть любой, вход для этого не нужен. Без предела такими запросами можно занять базу.
		if !s.limit.allow("logout address "+address(r), perAddress, s.now()) {
			return nil, errTooMany
		}
		if err := s.store.DeleteSession(hashToken(c.Value)); err != nil {
			return nil, err
		}
	}
	setCookie(w, r, "", -1)
	return struct{}{}, nil
}

func (s *server) me(w http.ResponseWriter, r *http.Request) (any, error) {
	u, err := s.user(w, r)
	return newUserView(u), err
}

func (s *server) startSession(w http.ResponseWriter, r *http.Request, u store.User) error {
	token := rand.Text() // 128 случайных бит
	if err := s.store.AddSession(hashToken(token), u.ID, s.now().Add(sessionLife), s.now()); err != nil {
		return err
	}
	setCookie(w, r, token, int(sessionLife.Seconds()))
	return nil
}

// user узнаёт человека по cookie. Раз в день продлевает сессию: кто заходит, того не выкидывает.
func (s *server) user(w http.ResponseWriter, r *http.Request) (store.User, error) {
	c, err := r.Cookie(cookieName)
	if err != nil {
		return store.User{}, errSignedOut
	}
	token := hashToken(c.Value)
	u, expires, err := s.store.Session(token, s.now())
	if err != nil {
		return store.User{}, err
	}
	if u.ID == 0 {
		return store.User{}, errSignedOut
	}
	if fresh := s.now().Add(sessionLife); fresh.Sub(expires) > 24*time.Hour {
		if err := s.store.ExtendSession(token, fresh); err != nil {
			return store.User{}, err
		}
		setCookie(w, r, c.Value, int(sessionLife.Seconds()))
	}
	return u, nil
}

// hashToken: если базу украдут, войти по хешу из неё не получится.
func hashToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func setCookie(w http.ResponseWriter, r *http.Request, value string, maxAge int) {
	http.SetCookie(w, &http.Cookie{Name: cookieName, Value: value, Path: "/", MaxAge: maxAge,
		HttpOnly: true, Secure: !isLocal(r.Host), SameSite: http.SameSiteLaxMode})
}

// isLocal: на своём компьютере и в домашней сети (телефон ходит на 192.168.x.x) HTTPS нет,
// во всех остальных местах cookie идёт только по нему.
func isLocal(host string) bool {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	ip, err := netip.ParseAddr(host)
	return host == "localhost" || err == nil && (ip.IsLoopback() || ip.IsPrivate())
}

// BehindProxy подставляет настоящий адрес человека, когда запрос передал наш прокси: иначе все были бы на одном адресе
// и делили бы один предел попыток. Чужим заголовкам не верим: их может написать кто угодно.
func BehindProxy(proxy netip.Addr, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if from, err := netip.ParseAddrPort(r.RemoteAddr); err == nil && from.Addr().Unmap() == proxy.Unmap() {
			// Прокси дописывает адрес в конец. Всё, что левее, мог прислать сам человек.
			list := strings.Split(strings.Join(r.Header.Values("X-Forwarded-For"), ","), ",")
			if ip, err := netip.ParseAddr(strings.TrimSpace(list[len(list)-1])); err == nil {
				r = r.WithContext(r.Context()) // копия: чужой запрос не меняем
				r.RemoteAddr = netip.AddrPortFrom(ip.Unmap(), 0).String()
			}
		}
		next.ServeHTTP(w, r)
	})
}

// address - откуда пришёл запрос. За прокси настоящий адрес подставляет BehindProxy.
func address(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// limiter считает попытки в памяти, после перезапуска сервера счёт начинается заново.
type limiter struct {
	mu    sync.Mutex
	seen  map[string]attempts
	swept time.Time // когда последний раз убирали старое
}

type attempts struct {
	count int
	until time.Time
}

func newLimiter() *limiter { return &limiter{seen: map[string]attempts{}} }

// allow засчитывает попытку и говорит, укладывается ли она в предел.
func (l *limiter) allow(key string, limit int, now time.Time) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if now.Sub(l.swept) > time.Minute {
		for k, a := range l.seen {
			if !now.Before(a.until) {
				delete(l.seen, k)
			}
		}
		l.swept = now
	}
	a := l.seen[key]
	if !now.Before(a.until) {
		a = attempts{until: now.Add(limitWindow)}
	}
	if a.count >= limit {
		return false
	}
	a.count++
	l.seen[key] = a
	return true
}

func (l *limiter) forget(key string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.seen, key)
}
