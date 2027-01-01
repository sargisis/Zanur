package main

import (
	"flag"
	"log"
	"net/http"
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
	log.Printf("API на http://%s", *addr)
	mux := http.NewServeMux()
	mux.Handle("/", web.New(courses, st, time.Now))
	mux.Handle("GET /scenes/", pictures(*public))
	log.Fatal(newServer(*addr, mux).ListenAndServe())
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

// newServer не ждёт вечно: кто шлёт запрос по байту или молчит, того отключаем, иначе такие соединения копятся.
func newServer(addr string, h http.Handler) *http.Server {
	return &http.Server{
		Addr: addr, Handler: h,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       time.Minute,
		MaxHeaderBytes:    16 << 10,
	}
}
