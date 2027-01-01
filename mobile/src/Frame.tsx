import { useImperativeHandle, useRef, type Ref } from 'react'
import { StyleSheet } from 'react-native'
import { WebView } from 'react-native-webview'

export type FrameHandle = { run: (script: string) => void }
export type FrameProps = {
  html: string
  ref?: Ref<FrameHandle> // run() выполняет код внутри страницы
  onLoad?: () => void
  onMessage?: (text: string) => void // страница зовёт window.say(text)
}

// Окошко со своей страницей: рисунок сцены или карта. В браузере вместо этого файла берётся Frame.web.tsx.
export default function Frame({ html, ref, onLoad, onMessage }: FrameProps) {
  const web = useRef<WebView<{}>>(null)
  useImperativeHandle(ref, () => ({ run: (script) => web.current?.injectJavaScript(script + '; true') }))
  return (
    <WebView<{}>
      ref={web}
      source={{ html: '<script>window.say = function (text) { window.ReactNativeWebView.postMessage(text) }</script>' + html }}
      originWhitelist={['*']}
      style={s.web}
      scrollEnabled={!!onMessage} // листают только карту
      bounces={false}
      overScrollMode="never"
      onLoadEnd={onLoad}
      onMessage={(e) => onMessage?.(e.nativeEvent.data)}
    />
  )
}

const s = StyleSheet.create({ web: { flex: 1, backgroundColor: 'transparent' } })
