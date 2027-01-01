import { createContext, useContext } from 'react'
import { Appearance, useColorScheme } from 'react-native'
import { recall, remember } from './memory'

// Тёмная версия - цвета мобильного макета, светлая - цвета сайта. Какую взять, решает
// телефон, пока человек не выбрал сам в настройках.
const light = {
  bg: '#eef1f9', surface: '#ffffff', ink: '#1b2340', muted: '#55608a', line: '#cdd5ea', step: '#cdd5ea',
  accent: '#2b3fa8', accentLight: '#dce3fa', onAccent: '#ffffff',
  bad: '#b8301d', badLight: '#fce5e0', good: '#1f6b4a', goodLight: '#ddf1e6',
}
const dark: typeof light = {
  bg: '#141b40', surface: '#202b5c', ink: '#eef1f9', muted: '#a9b4da', line: '#3b4676', step: '#4a5596',
  accent: '#ffd79a', accentLight: '#2c3a7a', onAccent: '#101430',
  bad: '#ffb3a0', badLight: '#4a2433', good: '#a8f0cc', goodLight: '#1f5a45',
}

export type Colors = typeof light

// Документы бумажные: в обеих темах одинаковые.
export const paper = {
  back: '#fff3da', edge: '#8e1e18', ink: '#1b2340', muted: '#6b6480', line: '#d8c39a', box: '#f6e2ba',
  bad: '#b3261e', photo: '#7b8fe0', red: '#c9302a', blue: '#2f55b0', green: '#1f7a5a', empty: '#cdb788', number: '#8a7448',
}

// Экраны с ночным рисунком (вход, карта) тёмные всегда: оборачивают содержимое в Palette.
export const night = dark
export const Palette = createContext<Colors | undefined>(undefined)
export function useColors() {
  const own = useContext(Palette)
  const system = useColorScheme() === 'dark' ? dark : light
  return own ?? system
}

// Выбранное оформление меняет тему всего приложения, вместе с клавиатурой.
export type Theme = 'light' | 'dark'
export function chooseTheme(theme: Theme) {
  remember('theme', theme)
  Appearance.setColorScheme(theme)
}

// Выбор с прошлого раза включаем до первой отрисовки, чтобы экран не мигал.
const chosen = recall('theme')
if (chosen === 'light' || chosen === 'dark') Appearance.setColorScheme(chosen)

// У React Native каждая толщина - отдельный шрифт, fontWeight с ними не работает.
export const font = {
  text: 'Onest_400Regular',
  bold: 'Onest_600SemiBold',
  heading: 'Oswald_500Medium',
  title: 'Oswald_600SemiBold',
}
