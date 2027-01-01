package main

import (
	"io"
	"io/fs"
	"mime"
	"net/http"
	"os"
	"strings"
	"time"
)

// Типы файлов называем сами: в Windows их берут из реестра, а на пустом Linux половины нет.
func init() {
	for ext, kind := range map[string]string{
		".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json",
		".svg": "image/svg+xml", ".png": "image/png", ".woff2": "font/woff2", ".ttf": "font/ttf",
		".wasm": "application/wasm", ".bin": "application/octet-stream", ".txt": "text/plain; charset=utf-8",
	} {
		if err := mime.AddExtensionType(ext, kind); err != nil {
			panic(err)
		}
	}
}

// pages отдаёт собранный сайт из папки site, а по /app/ - приложение из папки app.
// На неизвестный адрес отвечает кодом 404 и страницей сайта: она сама покажет «Ты вышел не на той станции».
func pages(site, app string) http.Handler {
	siteFiles, appFiles := os.DirFS(site), os.DirFS(app)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Сюда можно только зайти.", http.StatusMethodNotAllowed)
			return
		}
		if r.URL.Path == "/app" {
			http.Redirect(w, r, "/app/", http.StatusMovedPermanently)
			return
		}
		files, name := siteFiles, strings.TrimPrefix(r.URL.Path, "/")
		if rest, ok := strings.CutPrefix(name, "app/"); ok {
			files, name = appFiles, rest
		}
		if name == "" {
			name = "index.html"
		}
		w.Header().Set("X-Content-Type-Options", "nosniff")
		file, err := files.Open(name) // путь с «..» DirFS не примет
		if err != nil {
			notFound(w, siteFiles)
			return
		}
		defer file.Close()
		info, err := file.Stat()
		content, ok := file.(io.ReadSeeker)
		if err != nil || !ok || !info.Mode().IsRegular() { // папка - тоже 404, список файлов не показываем
			notFound(w, siteFiles)
			return
		}
		w.Header().Set("Cache-Control", cacheFor(r.URL.Path))
		_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(sendTime(info.Size())))
		http.ServeContent(w, r, info.Name(), info.ModTime(), content)
	})
}

func notFound(w http.ResponseWriter, site fs.FS) {
	w.Header().Set("Cache-Control", "no-cache")
	page, err := fs.ReadFile(site, "index.html")
	if err != nil {
		http.Error(w, "Такой страницы нет.", http.StatusNotFound)
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(http.StatusNotFound)
	_, _ = w.Write(page)
}

// cacheFor: у этих файлов в имени хеш, новая сборка даст новое имя, поэтому браузер может их не переспрашивать.
// Остальное он каждый раз сверяет с сервером, иначе человек застрянет на старой версии.
func cacheFor(path string) string {
	for _, hashed := range []string{"/assets/", "/app/_expo/static/", "/app/assets/"} {
		if strings.HasPrefix(path, hashed) {
			return "public, max-age=31536000, immutable"
		}
	}
	return "no-cache"
}

// sendTime - сколько ждать, пока человек скачает файл: считаем на медленный интернет, 32 КБ в секунду.
// Модель голоса весит 33 МБ и за обычные 30 секунд не успевает.
func sendTime(size int64) time.Duration {
	return writeTimeout + time.Duration(size/(32<<10))*time.Second
}
