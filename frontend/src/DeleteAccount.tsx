import { useState, type FormEvent } from 'react'
import { deleteAccount } from './api'
import Notice from './Notice'

type Props = { onDeleted: () => void; onBack: () => void }

export default function DeleteAccount({ onDeleted, onBack }: Props) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    if (!password) return setError('Напиши пароль')
    setBusy(true)
    try {
      await deleteAccount(password)
      onDeleted()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Notice
      image="train"
      title="Удалить аккаунт?"
      text="Пропадут почта, все слова и прогресс во всех языках. Вернуть их будет нельзя. Из резервных копий данные уйдут примерно через две недели."
    >
      <form className="delete" noValidate onSubmit={submit}>
        <div className="field">
          <label htmlFor="password">Пароль</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            aria-invalid={!!error}
            aria-describedby="password-note"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p id="password-note" className={error ? 'error small' : 'muted small'} role={error ? 'alert' : undefined}>
            {error || 'Чтобы никто не удалил аккаунт за тебя'}
          </p>
        </div>
        <div className="actions">
          <button className="danger" disabled={busy}>Удалить навсегда</button>
          <button type="button" className="link" onClick={onBack}>Оставить аккаунт</button>
        </div>
      </form>
    </Notice>
  )
}
