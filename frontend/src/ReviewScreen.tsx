import { getReview, type Course } from './api'
import AnswerForm from './AnswerForm'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = { course: Course; onHome: () => void }

export default function ReviewScreen({ course, onHome }: Props) {
  const { data: review, error, reload } = useLoad(() => getReview(course.id), course.id)

  if (error) return <Problem text={error} onRetry={reload} />
  if (!review) return null

  const card = review.card
  return (
    <main>
      <header className="row">
        <button className="link" onClick={onHome}>
          На главную
        </button>
        {card && <span className="muted">Осталось: {review.left}</span>}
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
      ) : (
        <>
          <h1>На сегодня всё</h1>
          <p>Слова вернутся, когда ты начнёшь их забывать.</p>
          <button autoFocus onClick={onHome}>На главную</button>
        </>
      )}
    </main>
  )
}
