import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { picture, type Course, type Home, type HomeScene } from './api'
import { loadSvg } from './loadSvg'

type Props = { course: Course; home: Home; current?: HomeScene; ride: boolean; onScene: (id: string) => void }

const WIDTH = 1440 // размер рисунка map.svg, в этих же координатах сервер отдаёт станции
const HEIGHT = 2500
const WAIT = 800 // пауза перед отправлением и сама поездка, в миллисекундах
const RIDE = 4000

// Карта курса: рисунок, а поверх него подписи станций. Открытая станция - обычная кнопка.
export default function Map({ course, home, current, ride, onScene }: Props) {
  const [svg, setSvg] = useState('')
  // Пока поезд в пути, человек ещё не на новой станции.
  const [riding, setRiding] = useState(ride && !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const here = riding ? undefined : current?.id
  const world = useRef<HTMLDivElement>(null)
  const { soon, chapters } = home
  const allPassed = home.scenes.every((s) => s.finished)
  const scenes = home.scenes.flatMap((s) => (s.map ? [{ ...s, map: s.map }] : []))
  // Где человек: на текущей станции, а если всё пройдено - перед той, что строится.
  const y = (current?.map ?? soon[0]?.map ?? scenes[scenes.length - 1].map).y

  useEffect(() => {
    let left = false
    loadSvg(picture(course.id, 'map')).then((text) => {
      if (!left) setSvg(text)
    })
    return () => {
      left = true
    }
  }, [course.id])

  // Что на рисунке горит, а что погашено, решают стили внутри map.svg, здесь только отметки.
  useLayoutEffect(() => {
    for (const s of scenes) {
      world.current!.querySelector(`[data-stop="${s.id}"]`)?.toggleAttribute('data-open', s.open)
      world.current!.querySelector(`[data-stop="${s.id}"]`)?.toggleAttribute('data-here', s.id === here)
      world.current!.querySelector(`[data-rail="${s.id}"]`)?.toggleAttribute('data-open', s.open)
    }
    // Туман держится на четыре станции выше. В рисунке он стоит для самой первой.
    world.current!.querySelector<SVGElement>('[data-fog]')?.style.setProperty('transform', `translateY(${y - scenes[0].map.y}px)`)
  }, [svg, home, here])

  // Layout: иначе готовый путь мелькнёт до того, как поезд тронется.
  useLayoutEffect(() => {
    if (!riding || !svg) return
    return drive(world.current!, current!.id, () => setRiding(false))
  }, [svg])

  // Карта намного выше окна и прокручивается: показываем станцию, где человек сейчас.
  useLayoutEffect(() => {
    const map = world.current!.parentElement!
    map.scrollTop = (y / HEIGHT) * world.current!.offsetHeight - map.clientHeight * 0.57
  }, [y])

  // На узком экране карта шире окна: ставим посередине середину между крайними станциями.
  const xs = scenes.map((s) => s.map.x)
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2 / WIDTH

  return (
    <nav className="map" aria-label="Карта">
      <div className="world" ref={world} style={{ '--middle': middle } as CSSProperties}>
        <div dangerouslySetInnerHTML={{ __html: svg }} />
        {scenes.map((s) =>
          s.open ? (
            <button className={s.id === here ? 'stop here' : 'stop'} style={place(s.map)} key={s.id} onClick={() => onScene(s.id)}>
              <strong>{s.title}</strong>
              <span>{s.id === here ? 'Ты здесь' : s.finished ? 'Пройдена' : 'Открыта'}</span>
            </button>
          ) : (
            <p className="stop closed" style={place(s.map)} key={s.id}>
              <strong>{s.title || '?'}</strong>
              {s.title && <span>Закрыта</span>}
            </p>
          ),
        )}
        {soon.map((s, i) => (
          <p className="stop closed" style={place(s.map)} key={s.map.y}>
            <strong>{s.title || '?'}</strong>
            {s.title && <span>{i === 0 && allPassed ? 'Скоро' : 'Закрыта'}</span>}
          </p>
        ))}
        {chapters.map((c, i) => (
          <p className="chapter" style={place(c.map)} key={c.map.y}>
            Глава {i + 1}
            {c.title && `. ${c.title}`}
          </p>
        ))}
      </div>
    </nav>
  )
}

const place = ({ x, y }: { x: number; y: number }) => ({ left: `${(x / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` })

// Ведёт поезд по рельсам к станции, а путь загорается за ним. Возвращает, как остановить.
function drive(world: HTMLElement, id: string, done: () => void) {
  const train = world.querySelector('[data-train]')
  const rail = [...world.querySelectorAll<SVGPathElement>(`[data-rail="${id}"] path`)] // три линии одного пути
  if (!train || rail.length === 0) {
    done() // станцию или рельсы ещё не нарисовали
    return
  }
  const length = rail[0].getTotalLength()
  let frame = 0
  const start = performance.now() + WAIT
  function step(now: number) {
    const t = Math.min(Math.max((now - start) / RIDE, 0), 1)
    const way = length * t * t * (3 - 2 * t) // плавно трогается и тормозит
    const { x, y } = rail[0].getPointAtLength(way)
    const back = rail[0].getPointAtLength(Math.max(way - 1, 0))
    const ahead = rail[0].getPointAtLength(way + 1)
    const angle = (Math.atan2(ahead.y - back.y, ahead.x - back.x) * 180) / Math.PI
    train!.setAttribute('transform', `translate(${x} ${y}) rotate(${angle})`)
    train!.setAttribute('opacity', String(Math.min(t * 10, (1 - t) * 10, 1))) // выезжает и пропадает у станции
    for (const line of rail) line.style.strokeDasharray = `${way} ${length + 30}`
    if (t < 1) frame = requestAnimationFrame(step)
    else finish()
  }
  function finish() {
    cancelAnimationFrame(frame)
    train!.removeAttribute('data-ride')
    for (const line of rail) line.style.strokeDasharray = ''
    done()
  }
  train.setAttribute('data-ride', '')
  step(performance.now())
  return () => cancelAnimationFrame(frame)
}
