import { Image } from 'react-native'
import { useColors, type Colors } from './theme'

// Иконки из макета. Цвет им даёт tintColor, сам файл красить не надо.
const files = {
  home: require('../assets/icons/home.png'),
  map: require('../assets/icons/map.png'),
  words: require('../assets/icons/words.png'),
  passport: require('../assets/icons/passport.png'),
  settings: require('../assets/icons/settings.png'),
  back: require('../assets/icons/back.png'),
  close: require('../assets/icons/close.png'),
  eye: require('../assets/icons/eye.png'),
}
export type IconName = keyof typeof files

export function Icon({ name, size = 24, color = 'ink', tint }: { name: IconName; size?: number; color?: keyof Colors; tint?: string }) {
  const c = useColors()
  return <Image source={files[name]} tintColor={tint ?? c[color]} style={{ width: size, height: size }} />
}
