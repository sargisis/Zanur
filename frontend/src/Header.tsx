type Props = {
  onBack: () => void
  done?: number // сколько уже пройдено
  total?: number // без total полоски прогресса нет
}

// Шапка сцены и повторения: стрелка назад и полоска прогресса.
export default function Header({ onBack, done = 0, total = 0 }: Props) {
  return (
    <header className="bar">
      <button className="back" aria-label="На главную" onClick={onBack}>
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 12H5m6-7-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" />
        </svg>
      </button>
      {total > 0 && (
        <>
          {/* Много отрезков на телефоне не разглядеть, тогда полоска сплошная. */}
          {total <= 12 ? (
            <div className="steps" aria-hidden="true">
              {Array.from({ length: total }, (_, i) => (
                <i key={i} className={i < done ? 'full' : ''} />
              ))}
            </div>
          ) : (
            <div className="steps solid" aria-hidden="true">
              <i className="full" style={{ width: `${(done / total) * 100}%` }} />
            </div>
          )}
          <span className="muted small">{Math.min(done + 1, total)} из {total}</span>
        </>
      )}
    </header>
  )
}
