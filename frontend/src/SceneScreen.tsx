import { useRef, useState } from 'react'
import { getScene, picture, restartScene, type Checked, type Course } from './api'
import AnswerForm from './AnswerForm'
import Header from './Header'
import LiveScene from './LiveScene'
import Loading from './Loading'
import Passport from './Passport'
import Problem from './Problem'
import Suspicion from './Suspicion'
import { useLoad } from './useLoad'

type Props = { course: Course; id: string; onScene: (id: string) => void; onHome: (passed?: string) => void }

// Enter сразу ведёт дальше, но экран остаётся наверху: там лицо и паспорт, а кнопка на телефоне ниже.
function focusButton(button: HTMLButtonElement | null) {
  button?.focus({ preventScroll: true })
  if (button) scrollTo(0, 0)
}

export default function SceneScreen({ course, id, onScene, onHome }: Props) {
  const { data: scene, error, reload } = useLoad(() => getScene(course.id, id), course.id + id)
  const [checked, setChecked] = useState<Checked>() // последний ответ на текущую реплику

  const played = useRef(false) // прошли хоть реплику сейчас, а не просто открыли старый итог

  if (error) return <Problem error={error} onRetry={reload} onHome={() => onHome()} />
  if (!scene) return <Loading />

  async function restart() {
    await restartScene(course.id, id).catch(() => {}) // если связи нет, об этом скажет reload
    reload()
  }

  async function next() {
    played.current = true
    await reload()
    setChecked(undefined)
  }

  // Сцену только что прошли: на карте поезд поедет к следующей станции.
  const goHome = () => onHome(scene.finished && played.current ? id : undefined)
  const line = scene.line
  // Поверили - персонаж улыбается: это лицо первого деления.
  // Среди своих шкалы нет, и лицо отвечает на сами слова: верно - улыбка, оговорка - удивление.
  const mood = checked?.verdict === 'correct' ? 1 : checked?.hint ? 2 : 0
  const level = scene.believed ? 1 : scene.home ? mood : (checked?.suspicion ?? scene.suspicion)
  const nextScene = scene.next
  // После ловушки персонаж говорит своё, а не повторяет вопрос.
  const says = checked?.reaction ?? line
  return (
    <main className={scene.finished ? 'split finished' : 'split'}>
      <Header onBack={goHome} done={scene.finished ? scene.total : scene.number - 1} total={scene.total} />
      {scene.live ? (
        <LiveScene course={course.id} image={scene.image} level={level} />
      ) : (
        <img className="picture" src={picture(course.id, scene.image)} alt="" />
      )}

      {line && says ? (
        <div className="content">
          {/* На телефоне название сцены видит только программа чтения с экрана: место нужнее реплике. */}
          <h1 className="wide-only">{scene.title}</h1>
          {scene.number === 1 && !checked && <p className="intro">{scene.intro}</p>}
          <section className="npc-line" key={line.id}>
            <div className="row small">
              <span className="muted">{line.speaker}</span>
              {!scene.home && <Suspicion level={level} />}
            </div>
            <p className="npc" lang={course.target} aria-live="polite">{says.npc}</p>
            <details key={says.npc}>
              <summary>Перевод</summary>
              {says.npcTranslation}
            </details>
          </section>
          {line.newWords.length > 0 && !checked && (
            <section className="new-words">
              <span className="muted small">{line.newWords.length > 1 ? 'Новые слова' : 'Новое слово'}</span>
              {line.newWords.map((w) => (
                <strong key={w.text}>
                  <span lang={course.target}>{w.text}</span> - {w.translation}
                </strong>
              ))}
            </section>
          )}
          <p>
            Скажи: <strong>«{line.task}»</strong>
          </p>
          <AnswerForm
            key={'answer' + line.id}
            course={course}
            base={'/scenes/' + id}
            item={line.id}
            tiles={line.tiles.length > 0 ? line.tiles : undefined}
            home={scene.home}
            onChecked={setChecked}
            onNext={next}
          />
        </div>
      ) : (
        <div className="content">
          <h1>{scene.title}</h1>
          <Passport course={course} scene={scene.title} believed={!!scene.believed} home={scene.home} name={scene.name} />
          {scene.believed && (
            <section className="npc-line">
              <p className="npc" lang={course.target}>{scene.believed.npc}</p>
              <details>
                <summary>Перевод</summary>
                {scene.believed.npcTranslation}
              </details>
            </section>
          )}
          <p>{scene.ending}</p>
          <section className="result good">
            <strong>Теперь ты можешь</strong>
            <p>{scene.skills}</p>
          </section>
          <section className="result plain">
            <strong>{nextScene ? 'До следующей сцены' : 'Попробуй в жизни'}</strong>
            <p>{scene.practice}</p>
          </section>
          <div className="actions">
            {nextScene ? (
              <button ref={focusButton} onClick={() => onScene(nextScene.id)}>Следующая сцена: {nextScene.title}</button>
            ) : (
              <button ref={focusButton} onClick={goHome}>На главную</button>
            )}
            <div className="links">
              {nextScene && <button className="link" onClick={goHome}>На главную</button>}
              <button className="link" onClick={restart}>Пройти ещё раз</button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
