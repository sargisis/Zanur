// Подключён в <head> и выполняется до первой отрисовки, чтобы тёмный экран не мигал светлым.
// Выбора нет - тему подскажет система, см. color-scheme в style.css.
document.documentElement.dataset.theme = localStorage.getItem('theme') ?? ''
