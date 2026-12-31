import { useEffect, useRef, useState, type FormEvent } from 'react'
import { reveal, sendAnswer, type Checked, type Course } from './api'
import Tiles from './Tiles'

type Props = {
  course: Course
  base: string // "/scenes/s0", "/review" или "/review/lines"
  item: string // реплика или слово, на которое отвечаем
  tiles?: string[] // если есть, ответ можно собрать из плиток
  free?: boolean // подсказки нет: неузнанный ответ не считаем ошибкой
  onChecked?: (checked: Checked) => void // сцена меняет шкалу и реплику персонажа
  onNext: () => void
}

// Поле ответа, разбор ошибки и переход дальше. Общее для сцены и повторения.
// Для новой реплики компонент создаётся заново (key в родителе), поэтому поле само очищается.
export default function AnswerForm({ course, base, item, tiles, free, onChecked, onNext }: Props) {
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  // Выбор «Написать самому» помним и для следующих реплик.
  const [writing, setWriting] = useState(() => localStorage.getItem('writing') === 'yes')
  const [checked, setChecked] = useState<Checked>()
  const [sent, setSent] = useState('') // последний проверенный ответ
  const [shown, setShown] = useState('') // ответ после «Показать ответ»
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const feedback = useRef<HTMLDivElement>(null)

  // На телефоне разбор ошибки может оказаться ниже экрана, прокручиваем к нему.
  useEffect(() => {
    if (checked) feedback.current?.scrollIntoView({ block: 'nearest' })
  }, [checked])

  const useTiles = tiles !== undefined && !writing
  const text = useTiles ? picked.map((i) => tiles[i]).join(' ') : typed

  function switchMode() {
    localStorage.setItem('writing', writing ? 'no' : 'yes')
    setWriting(!writing)
    setChecked(undefined)
  }

  // Пока один запрос не закончился, второй не отправляем: Enter легко нажать дважды.
  async function send(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    // Тот же ответ второй раз не отправляем, иначе подозрение вырастет за одну ошибку дважды.
    if (!text.trim() || text === sent) return
    send(async () => {
      const result = await sendAnswer(course.id, base, item, text)
      setChecked(result)
      setSent(text)
      onChecked?.(result)
      input.current?.focus()
    })
  }

  function insert(letter: string) {
    const el = input.current!
    el.setRangeText(letter, el.selectionStart!, el.selectionEnd!, 'end')
    setTyped(el.value)
    el.focus()
  }

  if (checked?.verdict === 'correct' || shown) {
    return (
      <div className={shown ? 'result' : 'result good'}>
        <h3>{shown ? 'Правильный ответ' : 'Верно'}</h3>
        <p lang={course.target}>{shown || checked?.answer}</p>
        <button autoFocus onClick={onNext}>
          Продолжить
        </button>
      </div>
    )
  }

  // Подозрение выросло: сначала лишний вопрос, к этой реплике история вернётся сама.
  if (checked?.pressure) {
    return (
      <div className="stack">
        <Mistake checked={checked} />
        <button autoFocus onClick={onNext}>
          Продолжить
        </button>
      </div>
    )
  }

  return (
    <form onSubmit={submit}>
      {useTiles ? (
        <Tiles lang={course.target} tiles={tiles} picked={picked} onChange={setPicked} />
      ) : (
        <>
          <input
            ref={input}
            autoFocus
            lang={course.target}
            aria-label="Твой ответ"
            placeholder="Твой ответ"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={300}
            value={text}
            onChange={(e) => setTyped(e.target.value)}
          />
          {course.keys.length > 0 && (
            <div className="keys">
              {course.keys.map((k) => (
                <button type="button" key={k} aria-label={`Вставить ${k}`} onClick={() => insert(k)}>
                  {k}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div ref={feedback} aria-live="polite">{checked && <Mistake checked={checked} free={free} />}</div>
      {error && <p role="alert">{error}</p>}

      <button disabled={!text.trim()}>{checked ? 'Исправить' : 'Ответить'}</button>
      <button
        type="button"
        className="link"
        disabled={busy}
        onClick={() => send(async () => setShown((await reveal(course.id, base, item)).answer))}
      >
        Показать ответ
      </button>
      {tiles && (
        <button type="button" className="link" onClick={switchMode}>
          {writing ? 'Собрать из слов' : 'Написать самому'}
        </button>
      )}
    </form>
  )
}

function Mistake({ checked, free }: { checked: Checked; free?: boolean }) {
  switch (checked.verdict) {
    case 'foreign':
      return (
        <div className="result bad">
          <h3>Легенда трещит</h3>
          <p>Тебя выдало слово «{checked.word}». {checked.hint}</p>
        </div>
      )
    case 'trap':
      return (
        <div className="result bad">
          <h3>Легенда трещит</h3>
          <p>{checked.hint}</p>
        </div>
      )
    case 'typo':
      return (
        <div className="result">
          <h3>Почти</h3>
          <p>Проверь буквы в слове «{checked.word}».</p>
        </div>
      )
    default:
      if (free) {
        return (
          <div className="result">
            <h3>Не узнаю этот ответ</h3>
            <p>Может быть, так тоже можно сказать. Попробуй иначе или посмотри наш вариант.</p>
          </div>
        )
      }
      return (
        <div className="result">
          <h3>Пока не то</h3>
          <p>Сверься с заданием и попробуй сказать иначе или посмотри ответ.</p>
        </div>
      )
  }
}
