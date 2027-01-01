import { useSyncExternalStore } from 'react'

// В браузере сменить тему системы нельзя, поэтому выбор человека помним сами.
type Theme = 'light' | 'dark'
const system = window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()
let chosen: Theme | undefined

export function setColorScheme(theme: Theme) {
  chosen = theme
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  system.addEventListener('change', listener)
  return () => {
    listeners.delete(listener)
    system.removeEventListener('change', listener)
  }
}

export const useColorScheme = () => useSyncExternalStore(subscribe, () => chosen ?? (system.matches ? 'dark' : 'light'))
