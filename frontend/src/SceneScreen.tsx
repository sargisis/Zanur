import { useState } from 'react'
import { getScene, restartScene, type Checked, type Course } from './api'
import AnswerForm from './AnswerForm'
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
    <main>
      <header className="row">
        <button className="link" onClick={onHome}>
          На главную
        </button>
        {line && <span className="muted">{scene.number} из {scene.total}</span>}
      </header>
      <img className="scene" src={`/scenes/${course.id}/${scene.image}.svg`} alt="" />
      <h1>{scene.title}</h1>

      {line && says ? (
        <>
          {scene.number === 1 && !checked && <p>{scene.intro}</p>}
          <section className="card" key={line.id}>
            <div className="row">
              <span className="muted">{line.speaker}</span>
              <Suspicion level={checked?.suspicion ?? scene.suspicion} />
            </div>
            <p className="npc" lang={course.target} aria-live="polite">{says.npc}</p>
            <details key={says.npc}>
              <summary>Перевод</summary>
              {says.npcTranslation}
            </details>
          </section>
          {line.newWords.length > 0 && (
            <section className="new-words">
              <span className="muted">{line.newWords.length > 1 ? 'Новые слова' : 'Новое слово'}</span>
              {line.newWords.map((w) => (
                <span key={w.text}>
                  <strong lang={course.target}>{w.text}</strong> - {w.translation}
                </span>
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
        </>
      ) : (
        <>
          <p>{scene.ending}</p>
          <button autoFocus onClick={onHome}>На главную</button>
          <button className="link" onClick={restart}>Пройти ещё раз</button>
        </>
      )}
    </main>
  )
}
