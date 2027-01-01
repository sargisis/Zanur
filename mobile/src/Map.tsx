import { useEffect, useMemo, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { WebView } from 'react-native-webview'
import { getPicture, type Course, type Home, type HomeScene } from './api'

type Props = { course: Course; home: Home; current?: HomeScene; ride: boolean; onScene: (id: string) => void }

const WIDTH = 1440 // размер рисунка map.svg, в этих же координатах сервер отдаёт станции
const HEIGHT = 2500

// Карта курса: тот же рисунок, что на сайте, во встроенном браузере. Нажали на станцию - страница
// присылает её id. Прокрутка, туман и поездка поезда живут внутри страницы.
export default function Map({ course, home, current, ride, onScene }: Props) {
  const [svg, setSvg] = useState('')

  useEffect(() => {
    let left = false
    getPicture(course.id, 'map').then((text) => {
      if (!left) setSvg(text)
    })
    return () => {
      left = true
    }
  }, [course.id])

  // useMemo: новая строка перезагрузила бы карту, и поезд поехал бы ещё раз.
  const html = useMemo(() => svg && page(svg, home, current, ride), [svg, home])

  return (
    <View style={s.map}>
      {html !== '' && (
        <WebView<{}>
          source={{ html }}
          originWhitelist={['*']}
          style={s.web}
          bounces={false}
          overScrollMode="never"
          onMessage={(e) => {
            const id = e.nativeEvent.data
            if (home.scenes.some((scene) => scene.id === id && scene.open)) onScene(id)
          }}
        />
      )}
    </View>
  )
}

const safe = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function page(svg: string, home: Home, current: HomeScene | undefined, ride: boolean) {
  const scenes = home.scenes.flatMap((scene) => (scene.map ? [{ ...scene, map: scene.map }] : []))
  const place = ({ x, y }: { x: number; y: number }) => `style="left:${(x / WIDTH) * 100}%;top:${(y / HEIGHT) * 100}%"`

  const stops = scenes.map((scene) =>
    scene.open
      ? `<button class="stop" data-id="${scene.id}" ${place(scene.map)}><strong>${safe(scene.title)}</strong><span>${scene.finished ? 'Пройдена' : 'Открыта'}</span></button>`
      : `<p class="stop closed" ${place(scene.map)}><strong>${safe(scene.title || '?')}</strong>${scene.title && '<span>Закрыта</span>'}</p>`,
  )
  const soon = home.soon.map(
    (stop) => `<p class="stop closed" ${place(stop.map)}><strong>${safe(stop.title || '?')}</strong>${stop.title && '<span>Скоро</span>'}</p>`,
  )
  const chapters = home.chapters.map(
    (chapter, i) => `<p class="chapter" ${place(chapter.map)}>Глава ${i + 1}${chapter.title && '. ' + safe(chapter.title)}</p>`,
  )

  // На узком экране карта шире окна: ставим посередине середину между крайними станциями.
  const xs = scenes.map((scene) => scene.map.x)
  const middle = (Math.min(...xs) + Math.max(...xs)) / 2 / WIDTH
  const y = (current?.map ?? home.soon[0]?.map ?? scenes[scenes.length - 1].map).y
  const data = {
    open: scenes.filter((scene) => scene.open).map((scene) => scene.id),
    here: current?.id ?? '',
    ride,
    y: y / HEIGHT, // где человек: сюда прокручиваем
    fog: y - scenes[0].map.y, // в рисунке туман стоит для самой первой станции
  }
  return `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><style>${css}</style>
<div class="map"><div class="world" style="--middle:${middle}">${svg}${stops.join('')}${soon.join('')}${chapters.join('')}</div></div>
<script>var data = ${JSON.stringify(data)};${script}</script>`
}

// Цвета и размеры те же, что у карты в style.css сайта.
const css = `
* { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body { margin: 0; height: 100%; overflow: hidden; background: #1b2455; font: 15px/1.3 -apple-system, Roboto, sans-serif; -webkit-user-select: none; user-select: none; }
.map { height: 100%; padding-bottom: 110px; overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: none; }
.map::-webkit-scrollbar { display: none; }
.world { --w: max(100vw, min(235vw, 907px)); position: relative; left: clamp(100vw - var(--w), 50vw - var(--w) * var(--middle), 0px); width: var(--w); aspect-ratio: 1440 / 2500; }
.world > svg { display: block; width: 100%; }
.stop, .chapter { position: absolute; transform: translateX(-50%); margin: 0; background: #141b40; border-radius: 12px; white-space: nowrap; text-align: center; }
.stop { display: grid; padding: 5px 10px; border: 0; color: #fff; font: inherit; }
.stop span { font-size: 13px; color: #b9c3ea; }
.stop.closed strong { color: #b9c3ea; }
.stop.here { color: #101430; background: #ffd79a; }
.stop.here span { color: inherit; }
.stop:active { opacity: 0.75; }
.chapter { padding: 5px 10px; color: #ffd79a; font-size: 15px; font-weight: 600; }
button.stop::before { content: ''; position: absolute; bottom: 100%; left: 50%; width: 118px; height: 100px; transform: translateX(-50%); } /* само здание тоже нажимается */
`

// Отметки data-open и data-here читают стили внутри map.svg. Поездка та же, что в Map.tsx на сайте.
const script = `
var world = document.querySelector('.world'), map = world.parentElement
var find = function (selector) { return world.querySelector(selector) }
var calm = matchMedia('(prefers-reduced-motion: reduce)').matches
data.open.forEach(function (id) {
  ;[find('[data-stop="' + id + '"]'), find('[data-rail="' + id + '"]')].forEach(function (part) { if (part) part.setAttribute('data-open', '') })
})
var fog = find('[data-fog]')
if (fog) fog.style.transform = 'translateY(' + data.fog + 'px)'
function look() { map.scrollTop = data.y * world.offsetHeight - map.clientHeight * 0.5 }
look()
addEventListener('resize', look)

function arrive() {
  var stop = find('[data-stop="' + data.here + '"]'), label = find('[data-id="' + data.here + '"]')
  if (stop) stop.setAttribute('data-here', '')
  if (!label) return
  label.classList.add('here')
  label.querySelector('span').textContent = 'Ты здесь'
}
function drive() {
  var train = find('[data-train]'), rail = world.querySelectorAll('[data-rail="' + data.here + '"] path')
  if (!train || !rail.length) return arrive()
  var length = rail[0].getTotalLength(), start = performance.now() + 800
  var dash = function (value) { rail.forEach(function (line) { line.style.strokeDasharray = value }) }
  train.setAttribute('data-ride', '')
  function step(now) {
    var t = Math.min(Math.max((now - start) / 4000, 0), 1), way = length * t * t * (3 - 2 * t) // плавно трогается и тормозит
    var at = rail[0].getPointAtLength(way), back = rail[0].getPointAtLength(Math.max(way - 1, 0)), ahead = rail[0].getPointAtLength(way + 1)
    train.setAttribute('transform', 'translate(' + at.x + ' ' + at.y + ') rotate(' + Math.atan2(ahead.y - back.y, ahead.x - back.x) * 180 / Math.PI + ')')
    train.setAttribute('opacity', Math.min(t * 10, (1 - t) * 10, 1))
    dash(way + ' ' + (length + 30))
    if (t < 1) return requestAnimationFrame(step)
    train.removeAttribute('data-ride')
    dash('')
    arrive()
  }
  step(performance.now())
}
if (data.ride && !calm) drive()
else arrive()

world.addEventListener('click', function (e) {
  var stop = e.target.closest('[data-id]')
  if (stop) window.ReactNativeWebView.postMessage(stop.dataset.id)
})
`

const s = StyleSheet.create({
  map: { flex: 1, backgroundColor: '#1b2455' },
  web: { flex: 1, backgroundColor: '#1b2455' },
})
