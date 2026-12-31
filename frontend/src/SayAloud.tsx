import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { Checked, Course } from './api'
import { loadVoice, openMic, recognize, voiceLoaded, type Mic } from './voice'

type Props = { course: Course; sound: Checked['sound']; onNext: () => void }
type Status = 'off' | 'loading' | 'ready' | 'opening' | 'recording' | 'listening'

const labels: Record<Status, string> = {
  off: 'Включить голос',
  loading: 'Загружаю',
  ready: 'Зажми и скажи',
  opening: 'Подожди',
  recording: 'Говори',
  listening: 'Слушаю',
}

// Предложение, а не проверка: «Продолжить» работает сразу.
// Модель сама исправляет ошибки, поэтому показываем только то, что она расслышала, без оценки.
export default function SayAloud({ course, sound, onNext }: Props) {
  const [status, setStatus] = useState<Status>(voiceLoaded() ? 'ready' : 'off')
  const [note, setNote] = useState('')
  const [heard, setHeard] = useState('')
  const mic = useRef<Mic>(undefined)
  const held = useRef(false) // кнопка сейчас зажата
  const recording = useRef(false) // отпустить могут раньше, чем React обновит status
  const here = useRef(true) // мы ещё на этой реплике

  // Ушли с реплики - микрофон выключается.
  useEffect(() => {
    here.current = true
    return () => {
      here.current = false
      mic.current?.close()
    }
  }, [])

  // Отпустили кнопку за пределами окна или переключились на другое - запись тоже кончается.
  useEffect(() => {
    window.addEventListener('blur', release)
    return () => window.removeEventListener('blur', release)
  })

  // Возвращает false, если пока микрофон включался, человек ушёл дальше.
  async function turnOnMic() {
    if (!mic.current?.alive()) {
      mic.current?.close()
      mic.current = await openMic()
      if (!here.current) mic.current.close()
    }
    return here.current
  }

  async function turnOn() {
    setStatus('loading')
    setNote('Разреши микрофон, если браузер спросит.')
    try {
      if (!(await turnOnMic())) return
      setNote('Загружаю модель.')
      await loadVoice(course.voice, (part) => setNote(`Загружаю модель: ${Math.round(part * 100)}%.`))
      localStorage.setItem('voice', 'yes')
      setNote('Готово. Зажми кнопку, скажи и отпусти.')
      setStatus('ready')
    } catch (e) {
      setNote((e as Error).message)
      setStatus('off')
    }
  }

  async function press() {
    if (status !== 'ready' || held.current) return
    held.current = true
    setHeard('')
    setNote('')
    setStatus('opening')
    try {
      if (!(await turnOnMic())) return
    } catch (e) {
      held.current = false
      setNote((e as Error).message)
      setStatus('ready')
      return
    }
    if (!held.current) {
      setNote('Микрофон готов. Зажми и скажи.')
      setStatus('ready')
      return
    }
    mic.current!.start()
    recording.current = true
    setStatus('recording')
  }

  async function release() {
    if (!held.current) return
    held.current = false
    if (!recording.current) return
    recording.current = false
    setStatus('listening')
    try {
      const pcm = await mic.current!.stop()
      const text = pcm && (await recognize(pcm, course.target))
      if (text) setHeard(text)
      else setNote(pcm ? 'Не расслышала. Скажи чуть громче или проверь микрофон.' : 'Слишком коротко. Держи кнопку, пока говоришь.')
    } catch (e) {
      setNote((e as Error).message)
    }
    setStatus('ready')
  }

  // Пробел пишет, Enter и здесь ведёт дальше.
  function keyDown(e: KeyboardEvent) {
    if (status === 'off' || (e.key !== ' ' && e.key !== 'Enter')) return
    e.preventDefault()
    if (e.repeat) return
    if (e.key === 'Enter') onNext()
    else press()
  }

  return (
    <section className="aloud">
      <div className="row">
        <strong>Скажи вслух</strong>
        {course.voice && (
          <button
            type="button"
            className={status === 'recording' ? 'voice danger' : 'voice'}
            aria-disabled={status === 'loading' || status === 'listening'}
            onClick={() => status === 'off' && turnOn()}
            onPointerDown={(e) => {
              if (e.button !== 0 || status !== 'ready') return
              e.currentTarget.setPointerCapture(e.pointerId)
              press()
            }}
            onPointerUp={release}
            onPointerCancel={release}
            onBlur={release}
            onKeyDown={keyDown}
            onKeyUp={(e) => e.key === ' ' && release()}
            onContextMenu={(e) => e.preventDefault()}
          >
            {labels[status]}
          </button>
        )}
      </div>
      <div aria-live="polite">
        {heard ? (
          <p>
            Расслышала: <strong lang={course.target}>{heard}</strong> <span className="muted small">Может и ослышаться.</span>
          </p>
        ) : (
          <p>{note || 'Один раз с экрана, второй - не глядя.'}</p>
        )}
      </div>
      {course.voice && status === 'off' && !note && localStorage.getItem('voice') !== 'yes' && (
        <p className="muted small">Голос загрузится один раз, 36 МБ. Записи не покидают устройство.</p>
      )}
      {sound && (
        <p className="sound">
          <span className="letter" lang={course.target}>{sound.letter}</span>
          <span>{sound.hint}</span>
        </p>
      )}
    </section>
  )
}
