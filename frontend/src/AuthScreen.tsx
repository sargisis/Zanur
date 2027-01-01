import { useState, type FormEvent } from 'react'
import { login, picture, register } from './api'

type Props = { isNew: boolean; onDone: () => void }

// Вход и регистрация - одна форма, отличаются только подписи, рисунок и адрес запроса.
export default function AuthScreen({ isNew, onDone }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  // Ошибка стоит под своим полем. Ответ сервера относится к обоим, он над кнопкой.
  const [error, setError] = useState<{ email?: string; password?: string; server?: string }>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const wrong = {
      email: email.includes('@') ? undefined : 'Напиши почту, например marko@example.com',
      password: passwordProblem(password, isNew),
    }
    setError(wrong)
    if (wrong.email || wrong.password) {
      document.getElementById(wrong.email ? 'email' : 'password')?.focus()
      return
    }
    setBusy(true)
    try {
      await (isNew ? register : login)(email, password)
      onDone()
    } catch (e) {
      setError({ server: (e as Error).message })
      setBusy(false)
    }
  }

  return (
    <main className="split auth">
      <img className="picture" src={picture('uk-ru', isNew ? 'train' : 'station')} alt="" />
      <form className="content" noValidate onSubmit={submit}>
        <div>
          <h1>{isNew ? 'Создай аккаунт' : 'С возвращением'}</h1>
          <p className="muted">
            {isNew
              ? 'Запомним, на какой реплике ты остановился и какие слова пора повторить.'
              : 'История ждёт там, где ты остановился.'}
          </p>
        </div>

        <div className="field">
          <label htmlFor="email">Почта</label>
          <input
            id="email"
            type="email"
            autoFocus
            autoComplete="email"
            aria-invalid={!!error.email}
            aria-describedby="email-note"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <p id="email-note" className="error small">{error.email}</p>
        </div>

        <div className="field">
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type="password"
            autoComplete={isNew ? 'new-password' : 'current-password'}
            aria-invalid={!!error.password}
            aria-describedby="password-note"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p id="password-note" className={error.password ? 'error small' : 'muted small'}>
            {error.password ?? (isNew && 'Не короче 8 символов')}
          </p>
        </div>

        {error.server && <p className="error" role="alert">{error.server}</p>}

        <div className="actions">
          <button disabled={busy}>{isNew ? 'Создать аккаунт' : 'Войти'}</button>
          <p className="muted">
            {isNew ? 'Уже есть аккаунт? ' : 'Ещё нет аккаунта? '}
            <a href={isNew ? '#login' : '#register'}>{isNew ? 'Войти' : 'Создать'}</a>
          </p>
        </div>
      </form>
    </main>
  )
}

function passwordProblem(password: string, isNew: boolean) {
  if (!password) return 'Напиши пароль'
  if (isNew && [...password].length < 8) return 'Нужно хотя бы 8 символов'
}
