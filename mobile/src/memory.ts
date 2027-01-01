import { Platform, Settings } from 'react-native'

// Выбор человека, который должен пережить перезапуск: оформление и способ ответа.
// На iPhone его хранит сам телефон. На Android такого без отдельного пакета нет, там помним до закрытия приложения.
type Key = 'theme' | 'writing'
const now: Partial<Record<Key, string>> = {}

export function recall(key: Key): string | undefined {
  return now[key] ?? (Platform.OS === 'ios' ? Settings.get('zanur-' + key) : undefined) ?? undefined
}

export function remember(key: Key, value: string) {
  now[key] = value
  if (Platform.OS === 'ios') Settings.set({ ['zanur-' + key]: value })
}
