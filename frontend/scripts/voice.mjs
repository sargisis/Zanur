// npm run voice - скачивает распознавание речи TinyASR в public/voice (36 МБ, в git не лежит).
// Версия закреплена, каждый файл сверяется с контрольной суммой. Что уже есть, заново не качает.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const from = 'https://raw.githubusercontent.com/dkaraush/tinyasr/c2e03f26442ab2e4b9e14c3919a85eede2f86d84/'
const to = join(import.meta.dirname, '..', 'public', 'voice')
// Внутри .bin обычный gzip. Имя другое, чтобы сервер не взялся распаковывать файл сам.
const files = [
  ['models/en-ru-uk.tzf.gz', 'en-ru-uk.bin', '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53'],
  ['models/silero_vad.onnx.gz', 'silero_vad.bin', '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13'],
  ['web/tinyasr.wasm', 'tinyasr.wasm', 'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7'],
  ['LICENSE', 'LICENSE.txt', 'cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30'],
]
const sum = (data) => createHash('sha256').update(data).digest('hex')

mkdirSync(to, { recursive: true })
for (const [source, name, want] of files) {
  const path = join(to, name)
  if (existsSync(path) && sum(readFileSync(path)) === want) {
    console.log(`${name}: уже есть`)
    continue
  }
  const res = await fetch(from + source)
  if (!res.ok) throw new Error(`${name}: сервер ответил ${res.status}`)
  const data = Buffer.from(await res.arrayBuffer())
  if (sum(data) !== want) throw new Error(`${name}: контрольная сумма не совпала, файл не сохранён`)
  writeFileSync(path, data)
  console.log(`${name}: скачан`)
}
