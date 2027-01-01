import { useEffect, useSyncExternalStore } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

// Ошибка iOS (bugs.webkit.org, 313800): приложению с экрана «Домой» достаётся окно ниже экрана на высоту строки с часами.
// Внизу остаётся полоса, рисовать в ней нельзя, видно только цвет страницы.
const installed = (navigator as Navigator & { standalone?: boolean }).standalone === true

function hasStrip() {
  const lost = screen.height - window.innerHeight
  return installed && window.innerWidth === screen.width && lost > 20 && lost < 120
}

function subscribe(listener: () => void) {
  window.addEventListener('resize', listener)
  return () => window.removeEventListener('resize', listener)
}

// Красим страницу в цвет низа экрана, тогда полоса выглядит его продолжением.
// Отступ снизу она уже дала, второй не нужен.
export function useEdge(color?: string) {
  const edge = useSafeAreaInsets()
  const strip = useSyncExternalStore(subscribe, hasStrip)
  useEffect(() => {
    if (!strip || !color) return
    document.documentElement.style.background = color
    document.body.style.background = color
  }, [strip, color])
  return strip ? { ...edge, bottom: 0 } : edge
}
