import { getHome, type Course } from './api'
import Loading from './Loading'
import Map from './Map'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = {
  course: Course
  passed?: string // сцена, которую закончили только что
  onScene: (id: string) => void
  onReview: () => void
  onSettings: () => void
}

// Главная: карта истории и карточка сцены, на которой человек остановился.
export default function Home({ course, passed, onScene, onReview, onSettings }: Props) {
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)

  if (error) return <Problem error={error} onRetry={reload} />
  if (!home) return <Loading night />

  // Сцены открываются по порядку, поэтому первая непройденная - та, где человек сейчас.
  const current = home.scenes.find((s) => s.open && !s.finished)

  // Поезд едет, только если новая станция открылась прямо сейчас.
  const before = current && home.scenes[home.scenes.indexOf(current) - 1]
  const ride = !!passed && before?.id === passed && !current?.started

  const ahead = home.soon[0] // станция, которая ещё строится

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
            <h2>{!ahead ? 'История пройдена' : ahead.title ? `Дальше: ${ahead.title}` : 'Продолжение следует'}</h2>
            <p className="muted">
              {ahead
                ? `${ahead.teaser ?? 'Эта станция ещё строится.'} А пока можно вернуться на любую из пройденных.`
                : 'Слова ещё будут возвращаться, а на любую станцию можно приехать снова.'}
            </p>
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
        <div className="row foot">
          <a className="to-app" href="/app/">Открыть приложение</a>
          <button className="link quiet" onClick={onSettings}>Настройки</button>
        </div>
      </section>

      <Map course={course} home={home} current={current} ride={ride} onScene={onScene} />
    </main>
  )
}
