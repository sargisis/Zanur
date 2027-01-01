package main

import (
	"flag"
	"log"
	"net/http"
	"net/netip"
	"os"
	"path/filepath"
	"strings"
	"time"

	"zanur/internal/store"
	"zanur/internal/story"
	"zanur/internal/web"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "адрес сервера")
	content := flag.String("content", "content", "папка с курсами")
	dbPath := flag.String("db", "zanur.db", "файл базы SQLite")
	public := flag.String("public", "../frontend/public", "папка с рисунками сцен: их берёт телефон, сайт отдаёт свои сам")
	site := flag.String("site", "../frontend/dist", "папка с собранным сайтом")
	app := flag.String("app", "../mobile/dist", "папка с приложением для экрана «Домой», открывается по /app/")
	proxy := flag.String("proxy", "", "адрес своего прокси, например 127.0.0.1: только ему верим, откуда пришёл человек")
	flag.Parse()

	courses, err := story.LoadAll(*content)
	if err != nil {
		log.Fatalf("ошибка в контенте:\n%v", err)
	}
	st, err := store.Open(*dbPath)
	if err != nil {
		log.Fatalf("база %s: %v", *dbPath, err)
	}
	defer st.Close()

	for _, c := range courses {
		log.Printf("курс %s: сцен %d, слов %d", c.ID, len(c.Scenes), len(c.Words))
	}
	for _, dir := range []string{*site, *app} {
		if _, err := os.Stat(filepath.Join(dir, "index.html")); err != nil {
			log.Printf("в папке %s нет сборки, её страниц не будет", dir)
		}
	}
	mux := http.NewServeMux()
	mux.Handle("/", pages(*site, *app))
	mux.Handle("/api/", web.New(courses, st, time.Now))
	mux.Handle("GET /scenes/", pictures(*public))
	var h http.Handler = mux
	if *proxy != "" {
		ip, err := netip.ParseAddr(*proxy)
		if err != nil {
			log.Fatalf("адрес прокси: %v", err)
		}
		h = web.BehindProxy(ip, h)
	}
	log.Printf("сервер на http://%s", *addr)
	log.Fatal(newServer(*addr, h).ListenAndServe())
}

// pictures отдаёт только рисунки: ни списка файлов, ни чего-то ещё из папки.
func pictures(dir string) http.Handler {
	files := http.FileServer(http.Dir(dir))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasSuffix(r.URL.Path, ".svg") && !strings.HasSuffix(r.URL.Path, ".png") {
			http.NotFound(w, r)
			return
		}
		files.ServeHTTP(w, r)
	})
}

// writeTimeout - сколько ждём, пока человек заберёт ответ. Большим файлам даём больше, см. sendTime.
const writeTimeout = 30 * time.Second

// newServer не ждёт вечно: кто шлёт запрос по байту или молчит, того отключаем, иначе такие соединения копятся.
func newServer(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr: addr, Handler: h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      writeTimeout,
		IdleTimeout:       time.Minute,
		MaxHeaderBytes:    16 << 10,
	}
}
