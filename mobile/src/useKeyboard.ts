import { useEffect, useState } from 'react'
import { Keyboard, Platform } from 'react-native'

// Открыта ли клавиатура. Пока она открыта, рисунок уступает ей место.
export function useKeyboard() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const ios = Platform.OS === 'ios' // iPhone предупреждает заранее, Android только по факту
    const show = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOpen(true))
    const hide = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOpen(false))
    return () => {
      show.remove()
      hide.remove()
    }
  }, [])
  return open
}
