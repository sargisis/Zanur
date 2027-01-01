import { useState } from 'react'
import { getCourses, getMe, logout, type User } from './api'
import AuthScreen from './AuthScreen'
import Home from './Home'
import ReviewScreen from './ReviewScreen'
import SceneScreen from './SceneScreen'
import { useLoad } from './useLoad'
import Problem from './Problem'

// Кто вошёл, знает сервер: cookie с сессией из кода страницы не видна.
export default function App() {
  const { data: me, error, reload } = useLoad(getMe, 'me')

  if (error) return <Problem text={error} onRetry={reload} />
  if (!me) return null
  if (!me.user) return <AuthScreen onUser={reload} />
  return <Lessons user={me.user} onLogout={() => logout().then(reload)} />
}

type Screen = { name: 'home' } | { name: 'scene'; id: string } | { name: 'review' }

function Lessons({ user, onLogout }: { user: User; onLogout: () => Promise<void> }) {
  const { data: courses, error, reload } = useLoad(getCourses, 'courses')
  const [screen, setScreen] = useState<Screen>({ name: 'home' })

  if (error) return <Problem text={error} onRetry={reload} />
  if (!courses) return null

  const course = courses[0] // выбор курса появится вместе со вторым курсом
  const goHome = () => setScreen({ name: 'home' })

  if (screen.name === 'scene') return <SceneScreen course={course} id={screen.id} onHome={goHome} />
  if (screen.name === 'review') return <ReviewScreen course={course} onHome={goHome} />
  return (
    <Home
      course={course}
      user={user}
      onScene={(id) => setScreen({ name: 'scene', id })}
      onReview={() => setScreen({ name: 'review' })}
      onLogout={onLogout}
    />
  )
}
