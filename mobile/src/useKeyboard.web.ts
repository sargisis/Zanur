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

// iPhone не всегда возвращает место после клавиатуры, и внизу остаётся пустая полоса.
// Если спрятать приложение и тут же показать, Safari меряет окно заново. Прокрутка при этом сбрасывается, её возвращаем.
let tallest = 0 // самое высокое окно, пока телефон не повернули
let width = 0
function measure() {
  if (width !== window.innerWidth) tallest = 0
  width = window.innerWidth
  tallest = Math.max(tallest, window.innerHeight)
}
measure()

function restore() {
  const root = document.getElementById('root')
  measure()
  if (!root || covered() || tallest - window.innerHeight < 5 || document.activeElement instanceof HTMLInputElement) return
  const scrolled = [...root.querySelectorAll('*')].filter((e) => e.scrollTop > 0).map((e) => [e, e.scrollTop] as const)
  root.style.display = 'none'
  void root.offsetHeight
  root.style.display = ''
  scrolled.forEach(([e, top]) => (e.scrollTop = top))
}
window.addEventListener('resize', measure)
window.addEventListener('focusout', () => setTimeout(restore, 250))

export function useKeyboard() {
  const [open, setOpen] = useState(covered)
  useEffect(() => {
    const update = () => setOpen(covered())
    view?.addEventListener('resize', update)
    return () => view?.removeEventListener('resize', update)
  }, [])
  return open
}
