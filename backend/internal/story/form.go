package story

import (
	"bytes"
	"encoding/json"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
)

// Form - как о человеке говорить: «Я втомився» или «Я втомилася». Первая форма курса - то, что записано
// в самих репликах. Отличия остальных лежат рядом, в поле "as": {"she": {...}}.
// Если в языке разницы нет, у курса нет и форм.
type Form struct {
	ID      string `json:"id"`
	Name    string `json:"name"`
	Example string `json:"example"`
}

// As - курс для выбранной формы. Не выбрал или формы больше нет - основной.
func (c *Course) As(form string) *Course {
	if other, ok := c.other[form]; ok {
		return other
	}
	return c
}

// HasForm: такую форму можно выбрать.
func (c *Course) HasForm(id string) bool {
	return slices.ContainsFunc(c.Forms, func(f Form) bool { return f.ID == id })
}

// loadForms загружает курс ещё раз для каждой другой формы: так она проходит те же проверки, что и основная.
func (c *Course) loadForms(dir string) error {
	if len(c.Forms) == 0 {
		return nil
	}
	c.other = map[string]*Course{}
	for _, f := range c.Forms[1:] {
		other, err := load(dir, f.ID)
		if err != nil {
			return fmt.Errorf("форма %s: %w", f.ID, err)
		}
		c.other[f.ID] = other
	}
	return nil
}

// readJSON читает файл курса. Поля "as" убирает, а отличия нужной формы ставит на место основных.
func readJSON(path, form string, v any) error {
	data, err := os.ReadFile(path)
	if err != nil {
		return err
	}
	name := filepath.Base(path)
	var tree any
	d := json.NewDecoder(bytes.NewReader(data))
	d.UseNumber()
	if err := d.Decode(&tree); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	if err := applyForm(tree, form); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	if data, err = json.Marshal(tree); err != nil {
		return err
	}
	d = json.NewDecoder(bytes.NewReader(data))
	d.DisallowUnknownFields() // опечатка в имени поля - тоже ошибка контента
	if err := d.Decode(v); err != nil {
		return fmt.Errorf("%s: %w", name, err)
	}
	return nil
}

func applyForm(node any, form string) error {
	switch node := node.(type) {
	case []any:
		for _, child := range node {
			if err := applyForm(child, form); err != nil {
				return err
			}
		}
	case map[string]any:
		if as, ok := node["as"].(map[string]any); ok {
			delete(node, "as")
			if other, ok := as[form].(map[string]any); ok {
				if err := replace(node, other); err != nil {
					return err
				}
			}
		}
		for _, child := range node {
			if err := applyForm(child, form); err != nil {
				return err
			}
		}
	}
	return nil
}

// replace ставит поля other поверх node. Заменить можно только то, что уже есть: остальное - опечатка.
func replace(node, other map[string]any) error {
	for _, key := range slices.Sorted(maps.Keys(other)) {
		old, ok := node[key]
		if !ok || key == "id" {
			return fmt.Errorf("в \"as\" поле %q, которого нельзя заменить", key)
		}
		child, isMap := old.(map[string]any)
		if with, ok := other[key].(map[string]any); ok && isMap {
			if err := replace(child, with); err != nil {
				return err
			}
			continue
		}
		node[key] = other[key]
	}
	return nil
}

// formNames - какие формы встречаются в "as". По ним ловим опечатку в имени формы.
func formNames(path string) ([]string, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var tree any
	if err := json.Unmarshal(data, &tree); err != nil {
		return nil, err
	}
	names := map[string]bool{}
	var walk func(any)
	walk = func(node any) {
		switch node := node.(type) {
		case []any:
			for _, child := range node {
				walk(child)
			}
		case map[string]any:
			if as, ok := node["as"].(map[string]any); ok {
				for name := range as {
					names[name] = true
				}
			}
			for _, child := range node {
				walk(child)
			}
		}
	}
	walk(tree)
	return slices.Sorted(maps.Keys(names)), nil
}
