// Голос: микрофон и распознавание. Звук обрабатывается прямо в браузере и никуда не отправляется.

type Reply = { id: number; progress?: number; done?: string; error?: string }
type Waiting = { ok: (heard: string) => void; fail: (e: Error) => void }

// Модель одна на всё приложение: загрузили раз, и она служит всем репликам.
let worker: Worker | undefined
let loading: Promise<string> | undefined
let loaded = false
let onProgress: (part: number) => void = () => {}
let lastId = 0
const waiting = new Map<number, Waiting>()

function ask(message: object): Promise<string> {
  if (!worker) {
    worker = new Worker(new URL('./voice-worker.js', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.progress !== undefined) return onProgress(data.progress)
      const w = waiting.get(data.id)
      waiting.delete(data.id)
      if (data.error !== undefined) w?.fail(new Error(data.error))
      else w?.ok(data.done ?? '')
    }
    worker.onerror = () => {
      for (const w of waiting.values()) w.fail(new Error('Распознавание не запустилось. Обнови страницу.'))
      waiting.clear()
    }
  }
  const id = ++lastId
  return new Promise((ok, fail) => {
    waiting.set(id, { ok, fail })
    worker!.postMessage({ id, ...message })
  })
}

export const voiceLoaded = () => loaded

export async function loadVoice(model: string, progress: (part: number) => void) {
  onProgress = progress
  loading ??= ask({ load: model })
  try {
    await loading
    loaded = true
  } catch (e) {
    loading = undefined // можно попробовать ещё раз
    onProgress = () => {} // остаток загрузки не должен затереть сообщение об ошибке
    throw e
  }
}

export const recognize = (pcm: Float32Array, lang: string) => ask({ pcm, lang })

export type Mic = {
  alive: () => boolean // наушники могли отключить
  start: () => void
  stop: () => Promise<Float32Array | null> // null - слишком коротко
  close: () => void
}

export async function openMic(): Promise<Mic> {
  if (!navigator.mediaDevices) throw new Error('На этом адресе браузер не даёт микрофон: нужен HTTPS.')
  let stream: MediaStream
  try {
    // Обработка звука выключена: модель училась на обычных записях.
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
  } catch (e) {
    const name = (e as Error).name
    if (name === 'NotAllowedError') throw new Error('Доступ к микрофону запрещён. Разреши его в настройках сайта или скажи без записи.')
    if (name === 'NotFoundError') throw new Error('Микрофон не найден. Подключи его или скажи без записи.')
    throw new Error('Микрофон не включился. Может быть, его занимает другая программа.')
  }
  const close = () => {
    stream.getTracks().forEach((t) => t.stop())
    if (ctx.state !== 'closed') ctx.close()
  }
  const ctx = new AudioContext()
  // Код для звукового потока браузер берёт только отдельным файлом, поэтому файл делаем из строки.
  const code = `registerProcessor('mic', class extends AudioWorkletProcessor {
    process(inputs) { if (inputs[0][0]) this.port.postMessage(inputs[0][0].slice()); return true }
  })`
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))
  try {
    await ctx.audioWorklet.addModule(url)
    await ctx.resume()
  } catch {
    close()
    throw new Error('Микрофон не включился. Обнови страницу и попробуй ещё раз.')
  } finally {
    URL.revokeObjectURL(url)
  }

  const node = new AudioWorkletNode(ctx, 'mic')
  let chunks: Float32Array[] = []
  let recording = false
  // Пока не пишем, помним только последние 0,3 секунды: иначе срежется начало первого слова.
  const tail = Math.ceil((ctx.sampleRate * 0.3) / 128)
  const limit = Math.ceil((ctx.sampleRate * 20) / 128)
  node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
    if (recording && chunks.length >= limit) return
    chunks.push(data)
    if (!recording && chunks.length > tail) chunks.shift()
  }
  ctx.createMediaStreamSource(stream).connect(node)

  return {
    alive: () => stream.active,
    start: () => {
      recording = true
    },
    stop: async () => {
      await new Promise((r) => setTimeout(r, 250)) // хвост последнего слова
      const said = chunks
      chunks = []
      recording = false
      const length = said.reduce((sum, c) => sum + c.length, 0)
      if (length < ctx.sampleRate * 0.8) return null
      return to16k(said, length, ctx.sampleRate)
    },
    close,
  }
}

// Модели нужно 16 кГц. По полсекунды тишины с краёв, чтобы короткое слово не потерялось.
async function to16k(chunks: Float32Array[], length: number, rate: number) {
  const ctx = new OfflineAudioContext(1, Math.ceil((length / rate + 1) * 16000), 16000)
  const buffer = ctx.createBuffer(1, length, rate)
  let at = 0
  for (const c of chunks) {
    buffer.getChannelData(0).set(c, at)
    at += c.length
  }
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  source.start(0.5)
  return (await ctx.startRendering()).getChannelData(0)
}
