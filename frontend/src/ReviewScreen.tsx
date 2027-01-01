import { useState } from 'react'
import { getReview, picture, type Course, type LineCard } from './api'
import AnswerForm, { type Outcome } from './AnswerForm'
import Header from './Header'
import Problem from './Problem'
import ReviewSummary, { type Reviewed } from './ReviewSummary'
import { useLoad } from './useLoad'

type Props = { course: Course; onHome: () => void }

export default function ReviewScreen({ course, onHome }: Props) {
  const { data: review, error, reload } = useLoad(() => getReview(course.id), course.id)
  const [total, setTotal] = useState(0) // сколько карточек было в начале, для полоски прогресса
  const [done, setDone] = useState<Reviewed[]>([]) // что повторили, для итога

  if (error) return <Problem text={error} onRetry={reload} />
  if (!review) return null
  if (review.left > total) setTotal(review.left)

  const { card, line } = review

  function next(item: string, outcome: Outcome, translation?: string) {
    setDone([...done, { ...outcome, item, translation }])
    return reload()
  }

  const header = <Header onBack={onHome} done={total - review.left} total={total} />

  if (card) {
    return (
      <main className="with-bar">
        {header}
        <div>
          <p className="muted">Как это сказать?</p>
          <h1 className="big">{card.translation}</h1>
        </div>
        <section className="card" key={card.word}>
          <img className="cover" src={picture(course.id, card.image)} alt="" />
          <div className="card-text">
            <p className="muted small">{card.scene}. {card.speaker}</p>
            {card.npc && <strong lang={course.target}>{card.npc}</strong>}
          </div>
        </section>
        <AnswerForm
          key={'answer' + card.word}
          course={course}
          base="/review"
          item={card.word}
          failed={card.failed}
          onNext={(outcome) => next(card.word, outcome, card.translation)}
        />
      </main>
    )
  }

  if (line) {
    return (
      <main className="with-bar">
        {header}
        <section className="card" key={line.id}>
          <img className="cover" src={picture(course.id, line.image)} alt="" />
          <div className="card-text">
            <p className="muted small">{line.scene}. {line.speaker}</p>
            <p className="npc" lang={course.target}>{line.npc}</p>
            <details>
              <summary>Перевод</summary>
              {line.npcTranslation}
            </details>
          </div>
        </section>
        <Hint line={line} />
        <AnswerForm
          key={'answer' + line.id}
          course={course}
          base="/review/lines"
          item={line.id}
          failed={line.failed}
          free={line.stage === 'free'}
          onNext={(outcome) => next(line.id, outcome)}
        />
      </main>
    )
  }

  return (
    <main className="with-bar">
      <Header onBack={onHome} />
      <h1>На сегодня всё</h1>
      <ReviewSummary course={course} items={done} />
      <div className="actions">
        <button autoFocus onClick={onHome}>На главную</button>
      </div>
    </main>
  )
}

// Чем выше ступень, тем меньше подсказки: готовая фраза, ситуация, ничего.
function Hint({ line }: { line: LineCard }) {
  switch (line.stage) {
    case 'translation':
      return <p>Скажи: <strong>«{line.task}»</strong></p>
    case 'situation':
      return <p>{line.situation}</p>
    case 'free':
      return <p className="muted">Ответь сам, без подсказки.</p>
  }
}
