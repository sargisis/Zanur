package story

import (
	"encoding/json"
	"maps"
	"os"
	"path/filepath"
	"testing"
)

// Сцены в папке draft ждут рисунков, сервер их не видит. Проверяем их вместе с курсом теми же правилами,
// чтобы потом осталось добавить рисунок и место на карте.
func TestDrafts(t *testing.T) {
	packs, err := filepath.Glob("../../content/*/draft/pack.json")
	if err != nil {
		t.Fatal(err)
	}
	type object = map[string]any
	read := func(path string) (v object) {
		t.Helper()
		data, err := os.ReadFile(path)
		if err == nil {
			err = json.Unmarshal(data, &v)
		}
		if err != nil {
			t.Fatalf("%s: %v", path, err)
		}
		return v
	}
	for _, path := range packs {
		drafts, dir := filepath.Dir(path), filepath.Dir(filepath.Dir(path))
		temp := filepath.Join(t.TempDir(), filepath.Base(dir))
		if err := os.Mkdir(temp, 0o755); err != nil {
			t.Fatal(err)
		}
		write := func(name string, v object) {
			t.Helper()
			data, err := json.Marshal(v)
			if err == nil {
				err = os.WriteFile(filepath.Join(temp, name), data, 0o644)
			}
			if err != nil {
				t.Fatal(err)
			}
		}

		pack, draft := read(filepath.Join(dir, "pack.json")), read(path)
		for _, id := range pack["scenes"].([]any) {
			write(id.(string)+".json", read(filepath.Join(dir, id.(string)+".json")))
		}
		for _, id := range draft["scenes"].([]any) {
			write(id.(string)+".json", read(filepath.Join(drafts, id.(string)+".json")))
		}
		for key := range draft["words"].(object) {
			if _, ok := pack["words"].(object)[key]; ok {
				t.Errorf("слово %s уже есть в курсе", key)
			}
		}
		maps.Copy(pack["words"].(object), draft["words"].(object))
		pack["scenes"] = append(pack["scenes"].([]any), draft["scenes"].([]any)...)
		pack["soon"] = nil // все будущие сцены уже включены
		write("pack.json", pack)

		c, err := Load(temp)
		if err != nil {
			t.Errorf("%s:\n%v", dir, err)
			continue
		}
		t.Logf("%s вместе с черновиками: сцен %d, слов %d", c.ID, len(c.Scenes), len(c.Words))
	}
}
