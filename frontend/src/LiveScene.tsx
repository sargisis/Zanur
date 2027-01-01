import { useEffect, useRef, useState } from 'react'
import { livePicture, picture } from './api'
import { loadSvg } from './loadSvg'

type Props = { course: string; image: string; level: number }

const MORPH = 500 // за сколько миллисекунд меняется лицо

// Живой рисунок сцены. Всё, что знает о героях и движении, лежит в самом файле SVG из папки курса:
// движение в его <style>, а вид контура на делениях подозрения 1-4 - в data-faces.
export default function LiveScene({ course, image, level }: Props) {
  const [svg, setSvg] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const shown = useRef<number>(undefined) // какое лицо уже нарисовано

  useEffect(() => {
    let left = false
    loadSvg(livePicture(course, image)).then((text) => {
      if (!left) setSvg(text)
    })
    return () => {
      left = true
    }
  }, [course, image])

  useEffect(() => {
    if (!svg) return
    const calm = shown.current === undefined || matchMedia('(prefers-reduced-motion: reduce)').matches
    shown.current = level
    return morph(box.current!, level, calm ? 0 : MORPH)
  }, [svg, level])

  // Пока живой рисунок не пришёл (или если не пришёл совсем), на его месте обычный.
  if (!svg) return <img className="picture" src={picture(course, image)} alt="" />
  return <div className="picture live" data-level={level} ref={box} dangerouslySetInnerHTML={{ __html: svg }} />
}

// Плавно переводит контуры от того, что на экране сейчас, к виду на нужном делении.
// Порядок чисел у всех видов одинаковый, поэтому хватает сдвинуть каждое число.
function morph(box: HTMLElement, level: number, time: number) {
  const parts = [...box.querySelectorAll<SVGPathElement>('path[data-faces]')].map((path) => {
    path.dataset.calm ??= path.getAttribute('d')! // деление 0: так контур записан в файле
    const target = level === 0 ? path.dataset.calm : path.dataset.faces!.split('|')[level - 1]
    return { path, target, from: numbers(path.getAttribute('d')!), to: numbers(target) }
  })
  let frame = 0
  const start = performance.now()
  function step(now: number) {
    const t = time ? Math.min((now - start) / time, 1) : 1
    const k = t * t * (3 - 2 * t) // плавный разгон и остановка
    for (const { path, target, from, to } of parts) {
      let n = 0
      const between = () => {
        const value = from[n] + (to[n] - from[n]) * k
        n++
        return value.toFixed(1)
      }
      path.setAttribute('d', t === 1 ? target : target.replace(NUMBER, between))
    }
    if (t < 1) frame = requestAnimationFrame(step)
  }
  step(start)
  return () => cancelAnimationFrame(frame)
}

const NUMBER = /-?[\d.]+/g
const numbers = (d: string) => d.match(NUMBER)!.map(Number)
