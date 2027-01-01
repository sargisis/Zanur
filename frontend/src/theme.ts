// Оформление хранится в браузере. При загрузке его включает public/theme.js.
export type Theme = 'light' | 'dark'

export function currentTheme(): Theme {
  const chosen = localStorage.getItem('theme')
  if (chosen === 'light' || chosen === 'dark') return chosen
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function chooseTheme(theme: Theme) {
  localStorage.setItem('theme', theme)
  document.documentElement.dataset.theme = theme
}
