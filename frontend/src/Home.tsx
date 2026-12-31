import { getHome, type Course, type HomeScene } from './api'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = { course: Course; onScene: (id: string) => void; onReview: () => void }

export default function Home({ course, onScene, onReview }: Props) {
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)

  if (error) return <Problem text={error} onRetry={reload} />
  if (!home) return null

  const current = home.scenes.find((s) => !s.finished)

  return (
    <main>
      <header className="row">
        <h1 className="logo">Zanur</h1>
        <span className="muted">{course.name}</span>
      </header>

      {home.due > 0 && (
        <section className="card row accent">
          <strong>Слов к повторению: {home.due}</strong>
          <button onClick={onReview}>Повторить</button>
        </section>
      )}

      {home.scenes.map((s) => (
        <section className="card" key={s.id}>
          <h2>{s.title}</h2>
          <p className={s.finished ? 'done' : 'muted'}>{status(s)}</p>
          <button className={s === current ? '' : 'secondary'} onClick={() => onScene(s.id)}>
            {s.finished ? 'Открыть' : s.started ? 'Продолжить' : 'Начать'}
          </button>
        </section>
      ))}
    </main>
  )
}

function status(s: HomeScene) {
  if (s.finished) return 'Пройдена'
  return s.started ? `Реплика ${s.line} из ${s.total}` : `Реплик: ${s.total}`
}
