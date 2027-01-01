import { useState, type FormEvent } from 'react'
import { login, register } from './api'

// Вход и регистрация - одна форма, отличаются только подписи и адрес запроса.
export default function AuthScreen({ onUser }: { onUser: () => void }) {
  const [isNew, setIsNew] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await (isNew ? register : login)(email, password)
      onUser()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  function switchMode() {
    setIsNew(!isNew)
    setError('')
  }

  return (
    <main>
      <h1 className="logo">Zanur</h1>
      <form className="auth" onSubmit={submit}>
        <h2>{isNew ? 'Регистрация' : 'Вход'}</h2>
        <label>
          Почта
          <input
            type="email"
            autoFocus
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
        <label>
          Пароль
          <input
            type="password"
            required
            minLength={isNew ? 8 : undefined}
            autoComplete={isNew ? 'new-password' : 'current-password'}
            aria-describedby={isNew ? 'password-hint' : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {isNew && <p id="password-hint" className="muted small">Не короче 8 символов</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{isNew ? 'Создать аккаунт' : 'Войти'}</button>
        <button type="button" className="link" onClick={switchMode}>
          {isNew ? 'У меня уже есть аккаунт' : 'Создать аккаунт'}
        </button>
      </form>
    </main>
  )
}
