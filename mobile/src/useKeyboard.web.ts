import { useEffect, useState } from 'react'

// Браузер не говорит, открыта ли клавиатура, но видимая часть окна становится заметно ниже.
// Заодно держим приложение ровно в видимой части: иначе клавиатура закрыла бы кнопку.
const view = window.visualViewport
const covered = () => !!view && window.innerHeight - view.height > 120

function fit() {
  const root = document.getElementById('root')
  if (!root || !view) return
  root.style.height = covered() ? view.height + 'px' : ''
  if (covered()) window.scrollTo(0, 0) // Safari сдвигает страницу к полю, а мы уже уместились
}
view?.addEventListener('resize', fit)
view?.addEventListener('scroll', fit)

export function useKeyboard() {
  const [open, setOpen] = useState(covered)
  useEffect(() => {
    const update = () => setOpen(covered())
    view?.addEventListener('resize', update)
    return () => view?.removeEventListener('resize', update)
  }, [])
  return open
}
