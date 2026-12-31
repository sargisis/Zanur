import { useState } from 'react'
import { getScene, picture, restartScene, type Checked, type Course } from './api'
import AnswerForm from './AnswerForm'
import Header from './Header'
import Problem from './Problem'
import Suspicion from './Suspicion'
import { useLoad } from './useLoad'

type Props = { course: Course; id: string; onHome: () => void }

export default function SceneScreen({ course, id, onHome }: Props) {
  const { data: scene, error, reload } = useLoad(() => getScene(course.id, id), course.id + id)
  const [checked, setChecked] = useState<Checked>() // последний ответ на текущую реплику

  if (error) return <Problem text={error} onRetry={reload} />
  if (!scene) return null

  async function restart() {
    await restartScene(course.id, id).catch(() => {}) // если связи нет, об этом скажет reload
    reload()
  }

  async function next() {
    await reload()
    setChecked(undefined)
  }

  const line = scene.line
  // После ловушки персонаж говорит своё, а не повторяет вопрос.
  const says = checked?.reaction ?? line
  return (
    <main className="split">
      <Header onBack={onHome} done={scene.finished ? scene.total : scene.number - 1} total={scene.total} />
      <img className="picture" src={picture(course.id, scene.image)} alt="" />

      {line && says ? (
        <div className="content">
          {/* На телефоне название сцены видит только программа чтения с экрана: место нужнее реплике. */}
          <h1 className="wide-only">{scene.title}</h1>
          {scene.number === 1 && !checked && <p className="intro">{scene.intro}</p>}
          <section className="npc-line" key={line.id}>
            <div className="row small">
              <span className="muted">{line.speaker}</span>
              <Suspicion level={checked?.suspicion ?? scene.suspicion} />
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
            tiles={line.tiles}
            onChecked={setChecked}
            onNext={next}
          />
        </div>
      ) : (
        <div className="content">
          <h1>{scene.title}</h1>
          <p>{scene.ending}</p>
          <div className="actions">
            <button autoFocus onClick={onHome}>На главную</button>
            <button className="link" onClick={restart}>Пройти ещё раз</button>
          </div>
        </div>
      )}
    </main>
  )
}
