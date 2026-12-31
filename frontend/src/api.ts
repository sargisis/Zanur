// Все запросы к бэкенду. Типы повторяют структуры из backend/internal/web.

export type Course = {
  id: string
  target: string
  native: string
  name: string
  about: string
  keys: string[]
  voice: string // модель распознавания из public/voice, пусто - голоса нет
}

export type HomeScene = {
  id: string
  title: string
  image: string
  line: number
  total: number
  started: boolean
  finished: boolean
}
export type Home = { scenes: HomeScene[]; due: number }

export type NewWord = { text: string; translation: string }
export type Line = {
  id: string
  speaker: string
  npc: string
  npcTranslation: string
  task: string
  tiles: string[]
  newWords: NewWord[]
}
export type Scene = {
  id: string
  title: string
  image: string
  intro: string
  number: number
  total: number
  finished: boolean
  suspicion: number
  line?: Line
  ending?: string
}

export type Card = { word: string; translation: string; scene: string; image: string; speaker: string; npc?: string }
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
}
// Повторяем либо слово (card), либо реплику (line). Если нет ни того ни другого, на сегодня всё.
export type Review = { left: number; card?: Card; line?: LineCard }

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

async function request<T>(path: string, body?: object): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api/courses' + path, body && { method: 'POST', body: JSON.stringify(body) })
  } catch {
    throw new Error('Нет связи с сервером. Проверь, что он запущен, и попробуй ещё раз.')
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || data === null) {
    throw new Error(data?.error ?? 'Сервер не отвечает. Проверь, что он запущен, и попробуй ещё раз.')
  }
  return data
}

export const getCourses = () => request<Course[]>('')
export const getHome = (course: string) => request<Home>(`/${course}/home`)
export const getScene = (course: string, id: string) => request<Scene>(`/${course}/scenes/${id}`)
export const restartScene = (course: string, id: string) => request<object>(`/${course}/scenes/${id}/restart`, {})
export const getReview = (course: string) => request<Review>(`/${course}/review`)

// base - "/scenes/s0", "/review" или "/review/lines": отвечают везде одинаково.
export const sendAnswer = (course: string, base: string, item: string, text: string) =>
  request<Checked>(`/${course}${base}/answer`, { item, text })
export const reveal = (course: string, base: string, item: string) =>
  request<{ answer: string }>(`/${course}${base}/reveal`, { item })
