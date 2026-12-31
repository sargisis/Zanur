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
	srv := &http.Server{Addr: *addr, Handler: web.New(courses, st, time.Now), ReadHeaderTimeout: 5 * time.Second}
	log.Fatal(srv.ListenAndServe())
}
