import { getHome, type Course } from './api'
import Map from './Map'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = {
  course: Course
  onScene: (id: string) => void
  onReview: () => void
  onSettings: () => void
}

// Главная: карта истории и карточка сцены, на которой человек остановился.
export default function Home({ course, onScene, onReview, onSettings }: Props) {
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)

  if (error) return <Problem text={error} onRetry={reload} />
  if (!home) return null

  // Сцены открываются по порядку, поэтому первая непройденная - та, где человек сейчас.
  const current = home.scenes.find((s) => s.open && !s.finished)

  return (
    <main className="home">
      <header className="row">
        <h1 className="logo">Zanur</h1>
        <strong className="course">{course.name}</strong>
      </header>

      <section className="stop-card">
        {current ? (
          <>
            <h2>{current.title}</h2>
            <p className="muted">{current.teaser}</p>
            <div className="steps" role="img" aria-label={`Пройдено реплик: ${current.line - 1} из ${current.total}`}>
              {Array.from({ length: current.total }, (_, i) => (
                <i key={i} className={i < current.line - 1 ? 'full' : ''} />
              ))}
            </div>
            <button onClick={() => onScene(current.id)}>{current.started ? 'Продолжить' : 'Начать'}</button>
          </>
        ) : (
          <>
            <h2>Продолжение следует</h2>
            <p className="muted">Дальше пути пока нет. Вернись на любую станцию или повтори то, что уже знаешь.</p>
          </>
        )}
        {home.due > 0 && (
          <div className="row">
            <div>
              <strong>К повторению: {home.due}</strong>
              <p className="muted small">Слова и фразы из сцен</p>
            </div>
            <button className="link" onClick={onReview}>Повторить</button>
          </div>
        )}
        <button className="link quiet" onClick={onSettings}>Настройки</button>
      </section>

      <Map course={course} home={home} current={current} onScene={onScene} />
    </main>
  )
}
