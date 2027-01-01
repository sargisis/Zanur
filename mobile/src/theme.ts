import { createContext, useContext } from 'react'
import { useColorScheme } from 'react-native'

// Те же цвета, что в frontend/src/style.css: светлая и тёмная версия. Какую взять, решает телефон.
const light = {
  bg: '#eef1f9', surface: '#ffffff', ink: '#1b2340', muted: '#55608a', line: '#cdd5ea',
  accent: '#2b3fa8', accentLight: '#dce3fa', onAccent: '#ffffff',
  bad: '#b8301d', badLight: '#fce5e0', good: '#1f6b4a', goodLight: '#ddf1e6',
}
const dark: typeof light = {
  bg: '#141a36', surface: '#202950', ink: '#eef1f9', muted: '#a9b4da', line: '#3b4676',
  accent: '#9db0ff', accentLight: '#2c3a7a', onAccent: '#141a36',
  bad: '#ff9c88', badLight: '#4a2433', good: '#7fd6ac', goodLight: '#1d4440',
}

export type Colors = typeof light

// Карта ночная в обеих темах, цвета кнопок и подписей взяты из её рисунка.
export const night: Colors = { ...dark, bg: '#1b2455', surface: '#141b40', muted: '#b9c3ea', line: '#35427f', accent: '#ffd79a', onAccent: '#101430' }

// Экран со своими цветами оборачивает содержимое в Palette, остальные берут тему телефона.
export const Palette = createContext<Colors | undefined>(undefined)
export function useColors() {
  const own = useContext(Palette)
  const system = useColorScheme() === 'dark' ? dark : light
  return own ?? system
}

// У React Native каждая толщина - отдельный шрифт, fontWeight с ними не работает.
export const font = {
  text: 'Onest_400Regular',
  bold: 'Onest_600SemiBold',
  title: 'Oswald_500Medium',
}
