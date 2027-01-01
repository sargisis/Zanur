import { useEffect, useState } from 'react'
import './intro.css'

// Заставка лендинга. Движение описано в intro.css, здесь только когда начать и когда закончить.
// loading - ждём рисунок, playing - идёт, ended - застыл последний кадр.
type Stage = 'loading' | 'playing' | 'ended'

const LENGTH = 8200 // чуть дольше самой анимации

export default function Intro() {
  const [svg, setSvg] = useState('')
  // Показываем один раз в этом браузере, потом сразу готовый кадр.
  const [stage, setStage] = useState<Stage>(() => (localStorage.getItem('intro') === 'seen' ? 'ended' : 'loading'))

  useEffect(() => {
    let left = false
    loadPicture().then((text) => {
      if (left) return
      setSvg(text)
      setStage((now) => (now === 'ended' ? 'ended' : text ? 'playing' : 'ended')) // без рисунка ждать нечего
    })
    return () => {
      left = true
    }
  }, [])

  // Любое действие человека важнее заставки: сразу показываем последний кадр.
  useEffect(() => {
    if (stage === 'ended') return
    const finish = () => {
      localStorage.setItem('intro', 'seen')
      setStage('ended')
    }
    const actions = ['keydown', 'pointerdown', 'wheel', 'touchmove'] as const
    actions.forEach((name) => addEventListener(name, finish, { passive: true }))
    const timer = stage === 'playing' ? setTimeout(finish, LENGTH) : undefined
    return () => {
      actions.forEach((name) => removeEventListener(name, finish))
      clearTimeout(timer)
    }
  }, [stage])

  return (
    <section className={'intro ' + stage}>
      {/* Рисунок вставлен в страницу, а не через <img>: иначе CSS не дотянется до его слоёв. Файл наш, чужого HTML тут нет. */}
      <div className="intro-picture" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="intro-shade" />
      <header className="row">
        <span className="logo">Zanur</span>
        <a href="#login">Войти</a>
      </header>
      <div className="intro-text">
        <h1>Одно чужое слово&nbsp;- и тебя раскроют</h1>
        <p>
          Учи языки внутри истории. У тебя чужое имя, чужой чемодан и незнакомцы, которым надо ответить так, чтобы
          поверили.
        </p>
        <a className="button" href="#register">Начать историю</a>
      </div>
      {/* Своего обработчика нет: нажатие и так заканчивает заставку. */}
      {stage !== 'ended' && <button className="intro-skip">Пропустить</button>}
    </section>
  )
}

async function loadPicture() {
  try {
    const res = await fetch('/intro.svg')
    const text = await res.text()
    return res.ok && text.startsWith('<svg') ? text : ''
  } catch {
    return ''
  }
}
