package main

import (
	"flag"
	"log"
	"net/http"
	"time"

	"zanur/internal/store"
	"zanur/internal/story"
	"zanur/internal/web"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "адрес сервера")
	content := flag.String("content", "content", "папка с курсами")
	dbPath := flag.String("db", "zanur.db", "файл базы SQLite")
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
	log.Fatal(newServer(*addr, web.New(courses, st, time.Now)).ListenAndServe())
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
