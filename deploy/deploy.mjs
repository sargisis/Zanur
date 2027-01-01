// node deploy/deploy.mjs - собирает Zanur и выкладывает на сервер. Прогресс людей не трогает.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { host, ssh } from './server.mjs'

const root = join(import.meta.dirname, '..')

function run(title, command, folder) {
  console.log(`\n${title}`)
  const { status } = spawnSync(command, { cwd: join(root, folder), stdio: 'inherit', shell: true })
  if (status !== 0) fail(title)
}

function fail(title) {
  console.error(`\nОстановился: ${title}. На сервере осталась прошлая версия.`)
  process.exit(1)
}

run('Тесты', 'go vet ./... && go test ./...', 'backend')
run('Сайт', 'npm run build', 'frontend')
run('Приложение', 'npm run web', 'mobile')
if (!existsSync(join(root, 'frontend/dist/voice/tinyasr.wasm'))) fail('нет модели голоса, скачай её: npm run voice в папке frontend')

console.log('\nОтправляю на сервер')
// Базы, ключи и .exe не берём.
const tar = spawn('tar', ['-cz', '--exclude=*.db*', '--exclude=*.exe', '--exclude=*.pem', '-f', '-', 'backend', 'frontend/dist', 'mobile/dist', 'deploy'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'inherit'],
})
const send = spawn('ssh', [...ssh, 'rm -rf next && mkdir next && tar -xz -C next'], { stdio: ['pipe', 'inherit', 'inherit'] })
tar.stdout.pipe(send.stdin)
send.stdin.on('error', () => {}) // связь оборвалась: об этом скажет код ниже
const ended = (p) => new Promise((done) => p.on('close', done).on('error', () => done(1)))
if ((await Promise.all([ended(tar), ended(send)])).some((code) => code !== 0)) fail('не удалось отправить')

console.log('\nСобираю и включаю')
if (spawnSync('ssh', [...ssh, 'sudo bash next/deploy/release.sh'], { stdio: 'inherit' }).status !== 0) {
  console.error('\nНе выложил, причина выше.')
  process.exit(1)
}
console.log(`\nГотово: https://${host}`)
