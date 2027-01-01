// Светлая или тёмная тема телефона. В браузере вместо этого файла берётся scheme.web.ts.
import { Appearance } from 'react-native'

export { useColorScheme } from 'react-native'
export const setColorScheme = (theme: 'light' | 'dark') => Appearance.setColorScheme(theme)
