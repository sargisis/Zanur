import { ApiError } from './api'
import Notice from './Notice'

type Props = { error: Error; onRetry: () => void; onHome?: () => void }

// Экран не загрузился. Если дело не в связи, показываем, что ответил сервер.
export default function Problem({ error, onRetry, onHome }: Props) {
  const offline = error instanceof ApiError && error.status === 0
  return (
    <Notice
      image="train"
      title={offline ? 'Связь пропала' : 'Не получилось'}
      text={offline ? 'То, что ты уже прошёл, сохранено. Проверь интернет и попробуй ещё раз.' : error.message}
    >
      <div className="actions">
        <button autoFocus onClick={onRetry}>Попробовать ещё раз</button>
        {onHome && <button className="link" onClick={onHome}>На главную</button>}
      </div>
    </Notice>
  )
}
