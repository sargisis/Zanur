import { useEffect, useImperativeHandle, useRef } from 'react'
import type { FrameProps } from './Frame'

// То же окошко в браузере - обычный iframe. Страницы только наши, поэтому код внутри можно выполнять.
export default function Frame({ html, ref, onLoad, onMessage }: FrameProps) {
  const frame = useRef<HTMLIFrameElement>(null)
  useImperativeHandle(ref, () => ({
    run: (script) => (frame.current?.contentWindow as unknown as { eval: (script: string) => void } | null)?.eval(script),
  }))

  useEffect(() => {
    const listen = (e: MessageEvent) => {
      if (e.source === frame.current?.contentWindow && typeof e.data === 'string') onMessage?.(e.data)
    }
    window.addEventListener('message', listen)
    return () => window.removeEventListener('message', listen)
  }, [onMessage])

  return (
    <iframe
      ref={frame}
      title="Рисунок"
      tabIndex={-1}
      srcDoc={'<script>window.say = function (text) { parent.postMessage(text, "*") }</script>' + html}
      onLoad={onLoad}
      style={{ display: 'block', width: '100%', height: '100%', border: 0 }}
    />
  )
}
