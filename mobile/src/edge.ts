import { useSafeAreaInsets } from 'react-native-safe-area-context'

// Отступы от краёв телефона. color - цвет низа экрана, он нужен только версии для браузера, см. edge.web.ts.
export const useEdge = (_color?: string) => useSafeAreaInsets()
