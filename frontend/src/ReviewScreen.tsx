import { getReview, type Course, type LineCard } from './api'
import AnswerForm from './AnswerForm'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = { course: Course; onHome: () => void }

export default function ReviewScreen({ course, onHome }: Props) {
  const { data: review, error, reload } = useLoad(() => getReview(course.id), course.id)

  if (error) return <Problem text={error} onRetry={reload} />
  if (!review) return null

  const { card, line } = review
  return (
    <main>
      <header className="row">
        <button className="link" onClick={onHome}>
          На главную
        </button>
        {review.left > 0 && <span className="muted">Осталось: {review.left}</span>}
      </header>

      {card ? (
        <>
          <p className="muted">Как это сказать?</p>
          <h1>{card.translation}</h1>
          <section className="card" key={card.word}>
            <p className="muted">{card.scene}. {card.speaker}</p>
            {card.npc && <p lang={course.target}>{card.npc}</p>}
          </section>
          <AnswerForm key={'answer' + card.word} course={course} base="/review" item={card.word} onNext={reload} />
        </>
      ) : line ? (
        <>
          <section className="card" key={line.id}>
            <p className="muted">{line.scene}. {line.speaker}</p>
            <p className="npc" lang={course.target}>{line.npc}</p>
            <details>
              <summary>Перевод</summary>
              {line.npcTranslation}
            </details>
          </section>
          <Hint line={line} />
          <AnswerForm
            key={'answer' + line.id}
            course={course}
            base="/review/lines"
            item={line.id}
            free={line.stage === 'free'}
            onNext={reload}
          />
        </>
      ) : (
        <>
          <h1>На сегодня всё</h1>
          <p>Слова и фразы вернутся, когда ты начнёшь их забывать.</p>
          <button autoFocus onClick={onHome}>На главную</button>
        </>
      )}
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
