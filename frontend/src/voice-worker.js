// Распознавание речи (TinyASR, WebAssembly) в отдельном потоке, чтобы страница не замирала.
// Библиотека написана на Rust: строки и звук кладём в её память сами и сами освобождаем.
let x, model
const memory = () => new Uint8Array(x.memory.buffer)

function text(p) {
  const m = memory()
  let end = p
  while (m[end]) end++
  return new TextDecoder().decode(m.slice(p, end))
}
function put(bytes) {
  const p = x.tinyasr_alloc(bytes.length)
  memory().set(bytes, p)
  return [p, bytes.length]
}
const free = ([p, n]) => x.tinyasr_dealloc(p, n)

// Вызов, который при неудаче возвращает 0 и пишет причину в err.
function must(call) {
  const err = put(new Uint8Array(512))
  const result = call(...err)
  const reason = text(err[0])
  free(err)
  if (!result) throw new Error(reason || 'модель не ответила')
  return result
}

// Файл берём из хранилища браузера, а в первый раз скачиваем. Сменилась версия модели - смени имя хранилища.
async function load(name, onProgress) {
  const url = '/voice/' + name
  const cache = await caches.open('voice-c2e03f2')
  let res = await cache.match(url)
  if (!res) {
    res = await fetch(url)
    // Вместо файла, которого нет, Vite отдаёт главную страницу.
    if (!res.ok || res.headers.get('content-type')?.includes('html')) {
      throw new Error('Файлов голоса нет на сервере. Их скачивает команда npm run voice.')
    }
    const total = Number(res.headers.get('content-length'))
    let loaded = 0
    const counter = new TransformStream({
      transform(chunk, out) {
        loaded += chunk.length
        if (total) onProgress?.(Math.min(1, loaded / total))
        out.enqueue(chunk)
      },
    })
    const data = await new Response(res.body.pipeThrough(counter)).arrayBuffer()
    res = new Response(data)
    // Нет места на диске - не беда, в следующий раз скачаем снова.
    await cache.put(url, res.clone()).catch(() => {})
  }
  const body = name.endsWith('.bin') ? res.body.pipeThrough(new DecompressionStream('gzip')) : res.body
  return new Uint8Array(await new Response(body).arrayBuffer())
}

async function start(name, onProgress) {
  const [wasm, vad, asr] = await Promise.all([load('tinyasr.wasm'), load('silero_vad.bin'), load(name + '.bin', onProgress)])
  const env = { now: () => performance.now() / 1000 }
  x = (await WebAssembly.instantiate(wasm, { env })).instance.exports
  const a = put(asr)
  const v = put(vad)
  model = must((err, n) => x.tinyasr_load(...a, ...v, err, n))
  free(a)
  free(v)
}

// pcm - звук 16 кГц. Язык у записи ровно один.
function recognize(pcm, lang) {
  const l = put(new TextEncoder().encode(lang + '\0'))
  const file = must((err, n) => x.tinyasr_file_new(model, l[0], 0, err, n)) // 0 - самый точный режим
  free(l)
  const sound = put(new Uint8Array(pcm.buffer))
  x.tinyasr_file_push(file, sound[0], pcm.length)
  free(sound)
  x.tinyasr_file_finish(file)
  let heard = ''
  for (let p; (p = x.tinyasr_file_next(file)); ) {
    for (const w of JSON.parse(text(p))) heard += (w.join ? '' : ' ') + w.text
  }
  x.tinyasr_file_free(file)
  return heard.trim()
}

onmessage = async ({ data: { id, load: name, pcm, lang } }) => {
  try {
    if (name) await start(name, (progress) => postMessage({ id, progress }))
    postMessage({ id, done: name ? '' : recognize(pcm, lang) })
  } catch (e) {
    postMessage({ id, error: e.message })
  }
}
