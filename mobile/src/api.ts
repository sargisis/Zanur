import Constants from 'expo-constants'
import { Platform } from 'react-native'
// Типы общие с сайтом: в приложение попадают только они, сам код сайта сюда не тянется.
import type * as Site from '../../frontend/src/api'

export type { LineCard, Review, Scene } from '../../frontend/src/api'

// Эти поля сервер присылает и сайту, но пользуется ими только телефон.
export type User = Site.User & { since: number } // когда завёл аккаунт, секунды Unix
export type HomeScene = Site.HomeScene & { image?: string; chapter: number }
export type Home = Omit<Site.Home, 'scenes'> & { scenes: HomeScene[]; next: string[]; name?: string } // next - переводы слов на сегодня
export type Checked = Site.Checked & { due?: number } // когда вернётся карточка
export type KnownWord = {
  text: string
  translation: string
  scene: string
  title: string
  image: string
  speaker: string
  phrase: string
  trap?: string
  due: number
  hard: boolean
}
// forms - как о человеке говорить: «он» или «она». Пусто - в языке нет разницы. form - что выбрано.
export type Form = { id: string; name: string; example: string }
export type Course = Site.Course & { forms: Form[]; form: string }
type Scene = Site.Scene
type Review = Site.Review

// Приложение пришло на телефон с компьютера, значит и сервер там же, на порту 8080.
// Другой адрес можно задать так: EXPO_PUBLIC_API=http://192.168.1.5:8080
const computer = Constants.expoConfig?.hostUri?.split(':')[0]
// В браузере сервер там же, откуда открыта страница, и адрес не нужен.
const server = process.env.EXPO_PUBLIC_API ?? (Platform.OS === 'web' ? '' : `http://${computer}:8080`)

export class ApiError extends Error {
  status: number
  constructor(status: number, text: string) {
    super(text)
    this.status = status
  }
}

// Код 0 - до сервера не достучались.
const noLink = () => new ApiError(0, 'Связь пропала. Проверь интернет и попробуй ещё раз.')
const WAIT = 10_000 // дольше сервер не ждём: телефон мог выйти из домашней сети

// Cookie с сессией телефон хранит и отправляет сам, как браузер.
async function request<T>(path: string, body?: object): Promise<T> {
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), WAIT)
  try {
    const res = await fetch(server + '/api' + path, {
      credentials: 'include',
      signal: stop.signal,
      ...(body && { method: 'POST', body: JSON.stringify(body) }),
    })
    const data = await res.json()
    if (!res.ok) throw data?.error ? new ApiError(res.status, data.error) : noLink()
    return data
  } catch (e) {
    throw e instanceof ApiError ? e : noLink()
  } finally {
    clearTimeout(timer)
  }
}

export const login = (email: string, password: string) => request<User>('/login', { email, password })
export const register = (email: string, password: string) => request<User>('/register', { email, password })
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

// Сессия кончилась посреди занятия: App показывает вход.
let signedOut = () => {}
export const onSignedOut = (action: () => void) => {
  signedOut = action
}

async function lesson<T>(path: string, body?: object): Promise<T> {
  try {
    return await request<T>('/courses' + path, body)
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) signedOut()
    throw e
  }
}

export const getCourses = () => lesson<Course[]>('')
export const chooseForm = (course: string, form: string) => lesson<object>(`/${course}/form`, { form })
export const getHome = (course: string) => lesson<Home>(`/${course}/home`)
export const getScene = (course: string, id: string) => lesson<Scene>(`/${course}/scenes/${id}`)
export const restartScene = (course: string, id: string) => lesson<object>(`/${course}/scenes/${id}/restart`, {})
export const getWords = (course: string) => lesson<KnownWord[]>(`/${course}/words`)
export const getReview = (course: string) => lesson<Review>(`/${course}/review`)

// base - "/scenes/s0", "/review" или "/review/lines": отвечают везде одинаково.
export const sendAnswer = (course: string, base: string, item: string, text: string) =>
  lesson<Checked>(`/${course}${base}/answer`, { item, text })
export const reveal = (course: string, base: string, item: string) =>
  lesson<{ answer: string; due?: number }>(`/${course}${base}/reveal`, { item })

// Адрес готовой картинки курса: фото на паспорт и лица персонажей.
export const fileUrl = (course: string, file: string) => `${server}/scenes/${course}/${file}`

// Рисунок текстом. Скачанный держим в памяти: он нужен на каждой реплике. Не загрузился - пустая строка.
const pictures = new Map<string, string>()
export async function getPicture(course: string, file: string) {
  const path = fileUrl(course, file + '.svg')
  const known = pictures.get(path)
  if (known) return known
  try {
    const res = await fetch(path)
    const text = await res.text()
    if (!res.ok || !text.startsWith('<svg')) return ''
    pictures.set(path, text)
    return text
  } catch {
    return ''
  }
}
