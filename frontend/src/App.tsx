import { useEffect, useState } from 'react'
import { getCourses, getMe, logout, type User } from './api'
import AuthScreen from './AuthScreen'
import Home from './Home'
import Landing from './Landing'
import ReviewScreen from './ReviewScreen'
import SceneScreen from './SceneScreen'
import Settings from './Settings'
import { useLoad } from './useLoad'
import Problem from './Problem'

// Кто вошёл, знает сервер: cookie с сессией из кода страницы не видна.
export default function App() {
  const { data: me, error, reload } = useLoad(getMe, 'me')

  if (error) return <Problem text={error} onRetry={reload} />
  if (!me) return null
  if (!me.user) return <Guest onDone={reload} />
  return <Lessons user={me.user} onLogout={() => logout().then(reload)} />
}

// Гость ходит по ссылкам #register и #login, поэтому кнопка «Назад» возвращает его на лендинг.
function Guest({ onDone }: { onDone: () => void }) {
  const [hash, setHash] = useState(location.hash)

  useEffect(() => {
    const update = () => {
      setHash(location.hash)
      scrollTo(0, 0)
    }
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])

  function done() {
    history.replaceState(null, '', location.pathname) // убираем #login из адреса
    onDone()
  }

  if (hash !== '#login' && hash !== '#register') return <Landing />
  // key: при переходе между входом и регистрацией форма создаётся заново, без старых ошибок.
  return <AuthScreen key={hash} isNew={hash === '#register'} onDone={done} />
}

// passed - сцена, которую закончили только что.
type Screen = { name: 'home'; passed?: string } | { name: 'settings' } | { name: 'scene'; id: string } | { name: 'review' }

function Lessons({ user, onLogout }: { user: User; onLogout: () => Promise<void> }) {
  const { data: courses, error, reload } = useLoad(getCourses, 'courses')
  const [screen, setScreen] = useState<Screen>({ name: 'home' })

  if (error) return <Problem text={error} onRetry={reload} />
  if (!courses) return null

  const course = courses[0] // выбор курса появится вместе со вторым курсом
  const goHome = () => setScreen({ name: 'home' })
  const leaveScene = (passed?: string) => setScreen({ name: 'home', passed })
  const goScene = (id: string) => setScreen({ name: 'scene', id })

  if (screen.name === 'scene') {
    // key: следующая сцена открывается заново, без остатков прошлой.
    return <SceneScreen key={screen.id} course={course} id={screen.id} onScene={goScene} onHome={leaveScene} />
  }
  if (screen.name === 'review') return <ReviewScreen course={course} onHome={goHome} />
  if (screen.name === 'settings') {
    return <Settings course={course} user={user} onHome={goHome} onLogout={onLogout} />
  }
  return (
    <Home
      course={course}
      passed={screen.passed}
      onScene={goScene}
      onReview={() => setScreen({ name: 'review' })}
      onSettings={() => setScreen({ name: 'settings' })}
    />
  )
}
