import { getHome, picture, type Course, type HomeScene } from './api'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = {
  course: Course
  onScene: (id: string) => void
  onReview: () => void
  onSettings: () => void
}

export default function Home({ course, onScene, onReview, onSettings }: Props) {
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)

  if (error) return <Problem text={error} onRetry={reload} />
  if (!home) return null

  // Первая непройденная сцена большая, остальные ниже строками.
  const current = home.scenes.find((s) => !s.finished)

  return (
    <main className="home">
      <header className="row">
        <h1 className="logo">Zanur</h1>
        <div className="row">
          <strong className="course">{course.name}</strong>
          {/* На компьютере настройки в шапке, на телефоне внизу под большим пальцем. Видна всегда одна кнопка. */}
          <div className="wide-nav">
            <button className="link" onClick={onSettings}>Настройки</button>
          </div>
        </div>
      </header>

      {current && (
        <section className="card">
          <img className="cover" src={picture(course.id, current.image)} alt="" />
          <div className="card-text">
            <h2>{current.title}</h2>
            <p className="muted small">{status(current)}</p>
            <button onClick={() => onScene(current.id)}>{current.started ? 'Продолжить' : 'Начать'}</button>
          </div>
        </section>
      )}

      {home.due > 0 && (
        <section className="review-card row">
          <div>
            <strong>К повторению: {home.due}</strong>
            <p className="muted small">Слова и фразы из сцен</p>
          </div>
          <button className="link" onClick={onReview}>Повторить</button>
        </section>
      )}

      {home.scenes.filter((s) => s !== current).map((s) => (
        <button className="scene-row" key={s.id} onClick={() => onScene(s.id)}>
          <span className="thumb"><img src={picture(course.id, s.image)} alt="" /></span>
          <span>
            <span className="scene-name">{s.title}</span>
            <span className={s.finished ? 'done small' : 'muted small'}>{status(s)}</span>
          </span>
        </button>
      ))}

      <div className="links home-links">
        <button className="link" onClick={onSettings}>Настройки</button>
      </div>
    </main>
  )
}

function status(s: HomeScene) {
  if (s.finished) return 'Пройдена'
  return s.started ? `Реплика ${s.line} из ${s.total}` : `Реплик: ${s.total}`
}
