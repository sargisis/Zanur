// Показывает собранную веб-версию телефону в домашней сети: http://<адрес компьютера>:5180/app/
// Страницы берёт из dist, а /api и рисунки - у сервера на 8080. Это только для проверки, в интернет не выставлять.
import { createReadStream, existsSync, statSync } from 'node:fs'
import http from 'node:http'
import { networkInterfaces } from 'node:os'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const dist = fileURLToPath(new URL('../dist', import.meta.url))
const port = Number(process.env.PORT ?? 5180)
const api = Number(process.env.API_PORT ?? 8080)
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ttf': 'font/ttf', '.ico': 'image/x-icon' }

if (!existsSync(join(dist, 'index.html'))) {
  console.log('Сначала собери: npm run web')
  process.exit(1)
}

http
  .createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (path.startsWith('/api/') || path.startsWith('/scenes/')) {
      const up = http.request({ host: '127.0.0.1', port: api, path: req.url, method: req.method, headers: req.headers }, (from) => {
        res.writeHead(from.statusCode, from.headers)
        from.pipe(res)
      })
      up.on('error', () => res.writeHead(502).end())
      return req.pipe(up)
    }
    if (!path.startsWith('/app/')) return res.writeHead(302, { location: '/app/' }).end()
    const file = join(dist, normalize(path.slice('/app'.length)))
    const found = file.startsWith(dist) && existsSync(file) && statSync(file).isFile()
    res.writeHead(200, { 'content-type': types[found ? extname(file) : '.html'] ?? 'application/octet-stream' })
    createReadStream(found ? file : join(dist, 'index.html')).pipe(res)
  })
  .listen(port, () => {
    const home = Object.values(networkInterfaces()).flat().find((n) => n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.'))
    console.log(`Открой на телефоне: http://${home?.address ?? 'localhost'}:${port}/app/`)
  })
