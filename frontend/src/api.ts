// Все запросы к бэкенду. Типы повторяют структуры из backend/internal/web.

export type Course = {
  id: string
  target: string
  native: string
  name: string
  about: string
  keys: string[]
  voice: string // модель распознавания из public/voice, пусто - голоса нет
  hero: Hero
}

// Чужие документы героя: их показывает итог сцены.
export type Hero = { name: string; job: string; city: string; portrait: string }

export type Point = { x: number; y: number } // место на карте, в координатах рисунка
export type HomeScene = {
  id: string
  title: string // пусто, если до главы ещё не дошли
  teaser: string
  map?: Point // нет, пока станция не нарисована
  line: number
  total: number
  open: boolean // закрытая ждёт, пока пройдут прошлую
  started: boolean
  finished: boolean
}
// Станция, которая ещё строится, или глава. До неё не дошли - title пустой.
export type HomeStop = { title: string; teaser?: string; map: Point }
export type Home = { scenes: HomeScene[]; soon: HomeStop[]; chapters: HomeStop[]; due: number; words: number }

export type NewWord = { text: string; translation: string }
export type Line = {
  id: string
  speaker: string
  npc: string
  npcTranslation: string
  task: string
  tiles: string[] // пусто - ответ только текстом
  newWords: NewWord[]
}
export type Scene = {
  id: string
  title: string
  image: string
  live: boolean // есть живая версия рисунка
  home: boolean // герой среди своих: подозрения нет
  intro: string
  number: number
  total: number
  finished: boolean
  suspicion: number
  line?: Line
  // Дальше только у пройденной сцены.
  ending?: string
  believed?: { npc: string; npcTranslation: string } // последняя фраза персонажа; нет - герою не поверили
  skills?: string // продолжение фразы «Теперь ты можешь...»
  practice?: string // задание вне приложения
  name?: string // настоящее имя, которое человек назвал в финале
  next?: { id: string; title: string } // у последней сцены нет
}

export type Card = { word: string; translation: string; scene: string; image: string; speaker: string; npc?: string; failed: boolean }
export type LineCard = {
  id: string
  stage: 'translation' | 'situation' | 'free'
  scene: string
  image: string
  speaker: string
  npc: string
  npcTranslation: string
  task?: string // только на ступени translation
  situation?: string // только на ступени situation
  failed: boolean // на этой карточке уже ошибались, а потом ушли с экрана
}
// Повторяем либо слово (card), либо реплику (line). Если нет ни того ни другого, на сегодня всё,
// а next - когда вернётся ближайшая карточка (секунды Unix).
export type Review = { left: number; next?: number; card?: Card; line?: LineCard }

export type Verdict = 'correct' | 'foreign' | 'trap' | 'typo' | 'wrong'
export type Checked = {
  verdict: Verdict
  word?: string
  hint?: string
  answer?: string
  sound?: { letter: string; hint: string } // как произнести трудный звук из ответа
  // Дальше только в сцене, в повторении этих полей нет.
  suspicion?: number
  reaction?: { npc: string; npcTranslation: string }
  pressure?: boolean // персонаж не верит и сейчас задаст лишний вопрос
}

// Рисунок сцены из public/scenes.
export const picture = (course: string, image: string) => `/scenes/${course}/${image}.svg`
export const livePicture = (course: string, image: string) => `/scenes/${course}/${image}.live.svg`

// Ошибка от сервера вместе с кодом ответа: по 401 понимаем, что человек не вошёл.
export class ApiError extends Error {
  status: number
  constructor(status: number, text: string) {
    super(text)
    this.status = status
  }
}

// Код 0 - до сервера не достучались: пропал интернет или сервер не запущен.
const NO_LINK = 'Связь пропала. Проверь интернет и попробуй ещё раз.'

async function request<T>(path: string, body?: object): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api' + path, body && { method: 'POST', body: JSON.stringify(body) })
  } catch {
    throw new ApiError(0, NO_LINK)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || data === null) {
    throw data?.error ? new ApiError(res.status, data.error) : new ApiError(0, NO_LINK)
  }
  return data
}

export type User = { email: string }

export const register = (email: string, password: string) => request<User>('/register', { email, password })
export const login = (email: string, password: string) => request<User>('/login', { email, password })
// Почту сервер знает сам, нужен только пароль.
export const deleteAccount = (password: string) => request<object>('/account/delete', { password })
export const logout = () => request<object>('/logout', {})

// Без user человек ещё не вошёл, это не ошибка.
export async function getMe(): Promise<{ user?: User }> {
  try {
    return { user: await request<User>('/me') }
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return {}
    throw e
  }
}

// Запросы урока. Если сессия кончилась посреди занятия, страница открывается заново уже со входом.
async function lesson<T>(path: string, body?: object): Promise<T> {
  try {
    return await request<T>('/courses' + path, body)
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      location.hash = 'login'
      location.reload()
    }
    throw e
  }
}

export const getCourses = () => lesson<Course[]>('')
export const getHome = (course: string) => lesson<Home>(`/${course}/home`)
export const getScene = (course: string, id: string) => lesson<Scene>(`/${course}/scenes/${id}`)
export const restartScene = (course: string, id: string) => lesson<object>(`/${course}/scenes/${id}/restart`, {})
export const getReview = (course: string) => lesson<Review>(`/${course}/review`)

// base - "/scenes/s0", "/review" или "/review/lines": отвечают везде одинаково.
export const sendAnswer = (course: string, base: string, item: string, text: string) =>
  lesson<Checked>(`/${course}${base}/answer`, { item, text })
export const reveal = (course: string, base: string, item: string) =>
  lesson<{ answer: string }>(`/${course}${base}/reveal`, { item })
