// Выбор человека в браузере лежит в localStorage. В приватном окне он может быть закрыт: тогда помним до закрытия.
type Key = 'theme' | 'writing'
const now: Partial<Record<Key, string>> = {}

export function recall(key: Key): string | undefined {
  try {
    return now[key] ?? localStorage.getItem('zanur-' + key) ?? undefined
  } catch {
    return now[key]
  }
}

export function remember(key: Key, value: string) {
  now[key] = value
  try {
    localStorage.setItem('zanur-' + key, value)
  } catch {
    // помним в now
  }
}
