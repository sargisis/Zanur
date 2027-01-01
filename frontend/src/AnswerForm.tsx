import { useEffect, useRef, useState, type FormEvent } from 'react'
import { reveal, sendAnswer, type Checked, type Course } from './api'
import SayAloud from './SayAloud'
import Tiles from './Tiles'

// Чем кончилась карточка повторения, для итога в конце.
export type Outcome = {
  answer: string
  result: 'remembered' | 'hard' | 'tomorrow' // tomorrow - без подсказки открыл ответ, это не ошибка
  hint?: string // объяснение ловушки, если в неё попал
}

type Props = {
  course: Course
  base: string // "/scenes/s0", "/review" или "/review/lines"
  item: string // реплика или слово, на которое отвечаем
  tiles?: string[] // если есть, ответ можно собрать из плиток
  home?: boolean // герой среди своих: про легенду не говорим
  free?: boolean // подсказки нет: неузнанный ответ не считаем ошибкой
  failed?: boolean // на этой карточке уже ошибались до того, как экран открыли
  onChecked?: (checked: Checked) => void // сцена меняет шкалу и реплику персонажа
  onNext: (outcome: Outcome) => Promise<void> // заканчивается, когда следующая карточка загружена
}

// Поле ответа, разбор ошибки и переход дальше. Общее для сцены и повторения.
// Для новой реплики компонент создаётся заново (key в родителе), поэтому поле само очищается.
export default function AnswerForm({ course, base, item, tiles, home, free, failed = false, onChecked, onNext }: Props) {
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<number[]>([])
  // Выбор «Написать самому» помним и для следующих реплик.
  const [writing, setWriting] = useState(() => localStorage.getItem('writing') === 'yes')
  const [checked, setChecked] = useState<Checked>()
  const [fixing, setFixing] = useState(false) // разбор ошибки прочитан, человек меняет ответ
  const [hard, setHard] = useState(failed) // ошибался на этой карточке
  const [hint, setHint] = useState<string>()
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
  const review = base.startsWith('/review')
  const bad = checked?.verdict === 'foreign' || checked?.verdict === 'trap'
  const text = useTiles ? picked.map((i) => tiles[i]).join(' ') : typed

  // Сервер считает так же: опечатка не ошибка, а неузнанный ответ без подсказки мог быть верным.
  function remember(result: Checked) {
    const { verdict } = result
    if (verdict === 'foreign' || verdict === 'trap' || (verdict === 'wrong' && !free)) setHard(true)
    if (result.hint) setHint(result.hint)
  }

  function next() {
    const answer = shown || checked?.answer || ''
    const outcome: Outcome =
      hard || (shown && !free) ? { answer, result: 'hard', hint } : { answer, result: shown ? 'tomorrow' : 'remembered' }
    send(() => onNext(outcome)) // через send, чтобы второе нажатие не засчитало карточку дважды
  }

  function switchMode() {
    localStorage.setItem('writing', writing ? 'no' : 'yes')
    setWriting(!writing)
    setChecked(undefined)
    setFixing(false)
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

  // «Исправить» возвращает плитки, а слово, которое тебя выдало, убирает из ответа.
  function fix() {
    setFixing(true)
    if (bad) setPicked(picked.filter((i) => tiles?.[i].toLowerCase() !== checked?.word))
    input.current?.focus()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (checked && !fixing) return fix()
    // Тот же ответ второй раз не отправляем, иначе подозрение вырастет за одну ошибку дважды.
    if (!text.trim() || text === sent) return
    send(async () => {
      const result = await sendAnswer(course.id, base, item, text)
      setChecked(result)
      remember(result)
      setFixing(false)
      setSent(text)
      onChecked?.(result)
      input.current?.focus()
    })
  }

  function type(value: string) {
    setTyped(value)
    setFixing(true)
  }

  function insert(letter: string) {
    const el = input.current!
    el.setRangeText(letter, el.selectionStart!, el.selectionEnd!, 'end')
    type(el.value)
    el.focus()
  }

  if (checked?.verdict === 'correct' || shown) {
    return (
      <div className="answer-form">
        <div className={shown ? 'result' : 'result good'}>
          <h3>{shown ? 'Правильный ответ' : 'Верно'}</h3>
          <p className="npc" lang={course.target}>{shown || checked?.answer}</p>
        </div>
        {!shown && <SayAloud course={course} sound={checked?.sound} onNext={next} />}
        <div className="actions">
          <button autoFocus onClick={next}>Продолжить</button>
        </div>
      </div>
    )
  }

  // Подозрение выросло: сначала лишний вопрос, к этой реплике история вернётся сама.
  if (checked?.pressure) {
    return (
      <div className="answer-form">
        <Mistake checked={checked} />
        <div className="actions">
          <button autoFocus onClick={next}>Продолжить</button>
        </div>
      </div>
    )
  }

  return (
    <form className="answer-form" onSubmit={submit}>
      {useTiles ? (
        <Tiles
          lang={course.target}
          tiles={tiles}
          picked={picked}
          bad={bad && !fixing ? checked?.word : undefined}
          closed={checked !== undefined && !fixing}
          onChange={(next) => {
            setPicked(next)
            setFixing(true)
          }}
        />
      ) : (
        <>
          <input
            ref={input}
            autoFocus
            lang={course.target}
            aria-label="Твой ответ"
            aria-invalid={bad && !fixing}
            placeholder="Твой ответ"
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            maxLength={300}
            value={text}
            onChange={(e) => type(e.target.value)}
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

      <div ref={feedback} aria-live="polite">{checked && <Mistake checked={checked} home={home} free={free} />}</div>
      {error && <p role="alert">{error}</p>}

      <div className="actions">
        {checked && !fixing ? (
          // key: это новая кнопка, поэтому в разборе ошибки она сама получает фокус.
          <button key="fix" autoFocus={useTiles} className={bad ? 'danger' : ''}>Исправить</button>
        ) : (
          <button key="send" disabled={!text.trim() || text === sent}>{review ? 'Проверить' : 'Ответить'}</button>
        )}
        <div className="links">
          <button
            type="button"
            className="link"
            disabled={busy}
            onClick={() => send(async () => setShown((await reveal(course.id, base, item)).answer))}
          >
            {review ? 'Не помню' : 'Показать ответ'}
          </button>
          {tiles && (
            <button type="button" className="link" onClick={switchMode}>
              {writing ? 'Собрать из слов' : 'Написать самому'}
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

function Mistake({ checked, home, free }: { checked: Checked; home?: boolean; free?: boolean }) {
  const title = home ? 'Дома так не говорят' : 'Легенда трещит'
  switch (checked.verdict) {
    case 'foreign':
      return (
        <div className="result bad">
          <h3>{title}</h3>
          <p>{!home && `Тебя выдало слово «${checked.word}». `}{checked.hint}</p>
        </div>
      )
    case 'trap':
      return (
        <div className="result bad">
          <h3>{title}</h3>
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
