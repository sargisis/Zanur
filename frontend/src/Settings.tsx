import { useState } from 'react'
import { getHome, type Course, type User } from './api'
import Header from './Header'
import { Fact } from './Landing'
import Problem from './Problem'
import { useLoad } from './useLoad'

type Props = { course: Course; user: User; onHome: () => void; onLogout: () => Promise<void> }

export default function Settings({ course, user, onHome, onLogout }: Props) {
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)
  // Тот же выбор, что у кнопки «Написать самому» в сцене. Хранится в браузере, см. AnswerForm.
  const [writing, setWriting] = useState(() => localStorage.getItem('writing') === 'yes')
  const [problem, setProblem] = useState('') // не удалось выйти

  if (error) return <Problem text={error} onRetry={reload} />
  if (!home) return null

  function choose(value: boolean) {
    localStorage.setItem('writing', value ? 'yes' : 'no')
    setWriting(value)
  }

  return (
    <main className="with-bar">
      <Header onBack={onHome} />
      <h1>Настройки</h1>
      <dl className="facts">
        <Fact name="Почта">{user.email}</Fact>
        <Fact name="Язык">{course.name}</Fact>
        <Fact name="Слов в памяти">{home.words}</Fact>
      </dl>
      <fieldset className="choice">
        <legend>Как отвечать</legend>
        <label>
          <input type="radio" name="writing" checked={!writing} onChange={() => choose(false)} />
          Плитки
        </label>
        <label>
          <input type="radio" name="writing" checked={writing} onChange={() => choose(true)} />
          Писать самому
        </label>
      </fieldset>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="actions">
        <button className="link" onClick={() => onLogout().catch((e: Error) => setProblem(e.message))}>
          Выйти из аккаунта
        </button>
      </div>
    </main>
  )
}
