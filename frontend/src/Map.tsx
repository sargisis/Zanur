import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { picture, type Course, type Home, type HomeScene } from './api'
import { loadSvg } from './loadSvg'

type Props = { course: Course; home: Home; current?: HomeScene; onScene: (id: string) => void }

const WIDTH = 1440 // размер рисунка map.svg, в этих же координатах сервер отдаёт станции
const HEIGHT = 900

// Карта курса: рисунок, а поверх него подписи станций. Открытая станция - обычная кнопка.
export default function Map({ course, home, current, onScene }: Props) {
  const [svg, setSvg] = useState('')
  const world = useRef<HTMLDivElement>(null)
  const { soon } = home
  const scenes = home.scenes.flatMap((s) => (s.map ? [{ ...s, map: s.map }] : []))
  const y = current?.map?.y ?? HEIGHT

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
      world.current!.querySelector(`[data-stop="${s.id}"]`)?.toggleAttribute('data-here', s.id === current?.id)
      world.current!.querySelector(`[data-rail="${s.id}"]`)?.toggleAttribute('data-open', s.open)
    }
  }, [svg, home])

  // В низком окне карта прокручивается: показываем станцию, где человек сейчас.
  useLayoutEffect(() => {
    const map = world.current!.parentElement!
    map.scrollTop = (y / HEIGHT) * world.current!.offsetHeight - map.clientHeight * 0.6
  }, [y])

  // На узком экране карта шире окна: ставим посередине середину между крайними станциями.
  const xs = scenes.map((s) => s.map.x).concat(soon ? soon.map.x : [])
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2 / WIDTH

  return (
    <nav className="map" aria-label="Карта">
      <div className="world" ref={world} style={{ '--middle': middle } as CSSProperties}>
        <div dangerouslySetInnerHTML={{ __html: svg }} />
        {scenes.map((s) =>
          s.open ? (
            <button className={s.id === current?.id ? 'stop here' : 'stop'} style={place(s.map)} key={s.id} onClick={() => onScene(s.id)}>
              <strong>{s.title}</strong>
              <span>{s.id === current?.id ? 'Ты здесь' : s.finished ? 'Пройдена' : 'Открыта'}</span>
            </button>
          ) : (
            <p className="stop closed" style={place(s.map)} key={s.id}>
              <strong>{s.title}</strong>
              <span>Закрыта</span>
            </p>
          ),
        )}
        {soon && (
          <p className="stop closed" style={place(soon.map)}>
            <strong>{soon.title}</strong>
            <span>Скоро</span>
          </p>
        )}
      </div>
    </nav>
  )
}

const place = ({ x, y }: { x: number; y: number }) => ({ left: `${(x / WIDTH) * 100}%`, top: `${(y / HEIGHT) * 100}%` })
