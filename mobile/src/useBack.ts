import { useEffect } from 'react'
import { BackHandler } from 'react-native'

// Кнопка «Назад» на Android ведёт на прошлый экран, а не закрывает приложение.
export function useBack(onBack: () => void) {
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack()
      return true
    })
    return () => back.remove()
  }, [onBack])
}
