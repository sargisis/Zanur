// node deploy/backup.mjs - скачивает свежую копию базы в папку Zanur-backups у тебя в профиле.
// Там почты и ответы людей: никому не отправляй. Копии старше 14 дней удаляет, как и сервер.
import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { ssh } from './server.mjs'

const to = join(homedir(), 'Zanur-backups')
const ask = (command) => {
  const r = spawnSync('ssh', [...ssh, command], { maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'inherit'] })
  if (r.status !== 0) throw new Error('сервер не отдал копию')
  return r.stdout
}

const file = ask('sudo zanur-backup').toString().trim()
if (!/^\/var\/backups\/zanur\/zanur-[\d-]+\.db$/.test(file)) throw new Error(`непонятный ответ: ${file}`)
const data = ask(`sudo cat ${file}`)
if (data.subarray(0, 15).toString() !== 'SQLite format 3') throw new Error('пришла не база')
mkdirSync(to, { recursive: true })
writeFileSync(join(to, basename(file)), data)
console.log(`Сохранил: ${join(to, basename(file))}`)

for (const name of readdirSync(to)) {
  const path = join(to, name)
  if (/^zanur-[\d-]+\.db$/.test(name) && Date.now() - statSync(path).mtimeMs > 14 * 24 * 3600 * 1000) rmSync(path)
}
