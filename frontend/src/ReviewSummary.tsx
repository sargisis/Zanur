import { useEffect } from 'react'
import type { Course } from './api'
import type { Outcome } from './AnswerForm'
import Fact from './Fact'

// Слово или фраза, которую повторили в этом занятии. У фразы перевода нет.
export type Reviewed = Outcome & { item: string; translation?: string }

type Props = { course: Course; items: Reviewed[] }

// Итог повторения: без счёта и оценок, трудное сначала. Собран в браузере, после обновления страницы начинается заново.
export default function ReviewSummary({ course, items }: Props) {
  const hard = items.filter((i) => i.result === 'hard')
  const tomorrow = items.filter((i) => i.result === 'tomorrow')
  const trapped = hard.filter((i) => i.hint) // попал в ловушку: объяснение важнее самого слова
  const remembered = items.filter((i) => i.result === 'remembered')

  // Фокус на кнопке внизу прокручивает длинный итог в конец, возвращаемся к началу.
  // Скобки нужны: scrollTo возвращает Promise, а React принял бы его за функцию очистки и упал.
  useEffect(() => {
    scrollTo(0, 0)
  }, [])

  return (
    <>
      <p className="muted">
        {hard.length > 0
          ? 'Трудное вернётся раньше остального.'
          : 'Слова и фразы вернутся, когда ты начнёшь их забывать.'}
      </p>
      {trapped.map((i) => (
        <section className="result bad" key={i.item}>
          <h3 lang={course.target}>{i.answer}</h3>
          {i.translation && <p>{i.translation}</p>}
          <p>{i.hint}</p>
        </section>
      ))}
      <List title="Трудное" course={course} items={hard.filter((i) => !i.hint)} open />
      <List title="Вернётся завтра" course={course} items={tomorrow} open />
      {/* Длинный список свёрнут: после большого повторения он занял бы несколько экранов. */}
      <List title="Вспомнил сам" course={course} items={remembered} open={remembered.length <= 6} />
    </>
  )
}

function List({ title, course, items, open }: Props & { title: string; open: boolean }) {
  if (items.length === 0) return null
  return (
    <details open={open}>
      <summary>{title}: {items.length}</summary>
      <dl className="facts">
        {items.map((i) => (
          <Fact key={i.item} name={<span lang={course.target}>{i.answer}</span>}>{i.translation}</Fact>
        ))}
      </dl>
    </details>
  )
}
