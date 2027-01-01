import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { WebView } from 'react-native-webview'
import { getPicture } from './api'
import { useColors } from './theme'

type Props = {
  course: string
  image?: string
  live?: boolean // есть живая версия: в ней движение и лица
  level?: number // какое лицо показать, 0-4
  fade?: boolean // нижний край растворяется в фоне экрана, верхний темнее под часами телефона
  shade?: boolean // темнее только верх
  style: StyleProp<ViewStyle>
}

// Рисунок во встроенном окошке браузера. Сами рисунки те же, что на сайте: движение в их <style>,
// лица в data-faces. React Native такого не умеет, а браузер умеет.
export default function Picture({ course, image, live = false, level = 0, fade, shade, style }: Props) {
  const c = useColors()
  const [html, setHtml] = useState('')
  const top = 'linear-gradient(#0b1030b3, #0b103000 110px)'
  const bottom = `linear-gradient(transparent 46%, ${c.bg})`
  const over = fade || shade ? `<style>body::after{content:"";position:fixed;inset:0;background:${fade ? top + ',' + bottom : top}}</style>` : ''
  const web = useRef<WebView<{}>>(null)

  useEffect(() => {
    let left = false
    async function load() {
      if (!image) return
      const moving = live && (await getPicture(course, image + '.live'))
      const svg = moving || (await getPicture(course, image))
      if (!left && svg) setHtml((moving ? livePage(svg) : stillPage(svg)) + over)
    }
    load()
    return () => {
      left = true
    }
  }, [course, image, live, over])

  function show(time: number) {
    web.current?.injectJavaScript(`window.show && show(${level}, ${time}); true`)
  }
  useEffect(() => {
    show(500)
  }, [level])

  return (
    <View style={[{ backgroundColor: c.surface, overflow: 'hidden' }, style]} pointerEvents="none" accessible={false}>
      {html !== '' && (
        <WebView<{}>
          ref={web}
          source={{ html }}
          originWhitelist={['*']}
          style={s.web}
          scrollEnabled={false}
          onLoadEnd={() => show(0)} // страница открылась позже, чем сменилось лицо
        />
      )}
    </View>
  )
}

const head = '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;overflow:hidden}'

const stillPage = (svg: string) =>
  `${head}img{display:block;width:100%;height:100%;object-fit:cover;object-position:50% 70%}</style><img src="data:image/svg+xml,${encodeURIComponent(svg)}">`

// show() плавно переводит контуры к нужному лицу. То же делает LiveScene.tsx на сайте.
const livePage = (svg: string) => `${head}body>div,svg{display:block;width:100%;height:100%}</style><div data-level="0">${svg}</div><script>
var box = document.querySelector('div'), number = /-?[\\d.]+/g, frame = 0
function show(level, time) {
  cancelAnimationFrame(frame)
  box.dataset.level = level
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) time = 0
  var parts = [].map.call(box.querySelectorAll('path[data-faces]'), function (path) {
    if (!path.dataset.calm) path.dataset.calm = path.getAttribute('d')
    var target = level ? path.dataset.faces.split('|')[level - 1] : path.dataset.calm
    return { path: path, target: target, from: path.getAttribute('d').match(number).map(Number), to: target.match(number).map(Number) }
  })
  var start = performance.now()
  function step(now) {
    var t = time ? Math.max(0, Math.min((now - start) / time, 1)) : 1, k = t * t * (3 - 2 * t)
    parts.forEach(function (p) {
      var n = 0
      p.path.setAttribute('d', t === 1 ? p.target : p.target.replace(number, function () {
        var value = p.from[n] + (p.to[n] - p.from[n]) * k
        n++
        return value.toFixed(1)
      }))
    })
    if (t < 1) frame = requestAnimationFrame(step)
  }
  step(start)
}
</script>`

const s = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } })
