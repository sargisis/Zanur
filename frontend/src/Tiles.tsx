import type { KeyboardEvent } from 'react'

type Props = {
  lang: string
  tiles: string[]
  picked: number[] // номера выбранных плиток по порядку: слова могут повторяться, номера нет
  onChange: (picked: number[]) => void
}

// Сверху собранный ответ, снизу все плитки. Нажал - слово ушло в ответ, нажал ещё раз - вернулось.
export default function Tiles({ lang, tiles, picked, onChange }: Props) {
  function toggle(i: number) {
    onChange(picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i])
  }

  // Обычно Enter нажимает кнопку, но у нас он везде отвечает. Плитку выбирает пробел.
  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === 'Enter') {
      e.preventDefault()
      e.currentTarget.form?.requestSubmit()
    }
  }

  return (
    <>
      <div className="tiles answer" lang={lang} role="group" aria-label="Твой ответ">
        {picked.length === 0 && <span className="muted" lang="">Собери ответ из слов</span>}
        {picked.map((i) => (
          // С клавиатуры слово убирают нижней плиткой, поэтому сюда Tab не заходит.
          <button type="button" key={i} tabIndex={-1} className="tile picked" onClick={() => toggle(i)}>
            {tiles[i]}
          </button>
        ))}
      </div>
      <div className="tiles" lang={lang} role="group" aria-label="Слова">
        {tiles.map((word, i) => (
          <button
            type="button"
            key={i}
            autoFocus={i === 0}
            className={picked.includes(i) ? 'tile used' : 'tile'}
            aria-pressed={picked.includes(i)}
            onClick={() => toggle(i)}
            onKeyDown={onKeyDown}
          >
            {word}
          </button>
        ))}
      </div>
      <p className="muted keyboard-hint">Пробел выбирает слово, Enter отвечает.</p>
    </>
  )
}
