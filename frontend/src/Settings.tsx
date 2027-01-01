import { useState } from 'react'
import { getHome, type Course, type User } from './api'
import Fact from './Fact'
import Header from './Header'
import Loading from './Loading'
import Problem from './Problem'
import { chooseTheme, currentTheme, type Theme } from './theme'
import { useLoad } from './useLoad'

type Props = { course: Course; user: User; onHome: () => void; onLogout: () => Promise<void>; onDelete: () => void }

export default function Settings({ course, user, onHome, onLogout, onDelete }: Props) {
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)
  // Тот же выбор, что у кнопки «Написать самому» в сцене. Хранится в браузере, см. AnswerForm.
  const [writing, setWriting] = useState(() => localStorage.getItem('writing') === 'yes')
  const [theme, setTheme] = useState(currentTheme)
  const [problem, setProblem] = useState('') // не удалось выйти

  if (error) return <Problem error={error} onRetry={reload} onHome={onHome} />
  if (!home) return <Loading />

  function choose(value: boolean) {
    localStorage.setItem('writing', value ? 'yes' : 'no')
    setWriting(value)
  }

  function chooseLook(value: Theme) {
    chooseTheme(value)
    setTheme(value)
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
      <fieldset className="choice">
        <legend>Оформление</legend>
        <label>
          <input type="radio" name="theme" checked={theme === 'light'} onChange={() => chooseLook('light')} />
          Светлое
        </label>
        <label>
          <input type="radio" name="theme" checked={theme === 'dark'} onChange={() => chooseLook('dark')} />
          Тёмное
        </label>
      </fieldset>
      {problem && <p className="error" role="alert">{problem}</p>}
      <div className="actions">
        <button className="link" onClick={() => onLogout().catch((e: Error) => setProblem(e.message))}>
          Выйти из аккаунта
        </button>
        <button className="link faint" onClick={onDelete}>Удалить аккаунт</button>
        <a className="faint" href="/licenses.txt" target="_blank">Лицензии</a>
      </div>
    </main>
  )
}
