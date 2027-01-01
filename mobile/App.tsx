import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular'
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold'
import { Oswald_500Medium } from '@expo-google-fonts/oswald/500Medium'
import { useFonts } from 'expo-font'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useState } from 'react'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { getCourses, getMe, logout, onSignedOut } from './src/api'
import AuthScreen from './src/AuthScreen'
import Home from './src/Home'
import ReviewScreen from './src/ReviewScreen'
import SceneScreen from './src/SceneScreen'
import { Loading, Problem } from './src/ui'
import { useLoad } from './src/useLoad'

export default function App() {
  const [ready] = useFonts({ Onest_400Regular, Onest_600SemiBold, Oswald_500Medium })
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {ready && <Main />}
    </SafeAreaProvider>
  )
}

// Кто вошёл, знает сервер.
function Main() {
  const { data: me, error, reload } = useLoad(getMe, 'me')

  useEffect(() => onSignedOut(reload), [reload])

  if (error) return <Problem error={error} onRetry={reload} />
  if (!me) return <Loading />
  if (!me.user) return <AuthScreen onDone={reload} />
  return <Lessons onLogout={() => logout().catch(() => {}).then(reload)} />
}

// passed - сцена, которую закончили только что: на карте поедет поезд.
type Screen = { name: 'home'; passed?: string } | { name: 'scene'; id: string } | { name: 'review' }

function Lessons({ onLogout }: { onLogout: () => void }) {
  const { data: courses, error, reload } = useLoad(getCourses, 'courses')
  const [screen, setScreen] = useState<Screen>({ name: 'home' })
  const goHome = useCallback((passed?: string) => setScreen({ name: 'home', passed }), [])
  const goMap = useCallback(() => goHome(), [goHome])
  const goScene = (id: string) => setScreen({ name: 'scene', id })

  if (error) return <Problem error={error} onRetry={reload} />
  if (!courses) return <Loading />

  const course = courses[0] // выбор курса появится вместе со вторым курсом
  if (screen.name === 'scene') {
    // key: следующая сцена открывается заново, без остатков прошлой.
    return <SceneScreen key={screen.id} course={course} id={screen.id} onScene={goScene} onHome={goHome} />
  }
  if (screen.name === 'review') return <ReviewScreen course={course} onScene={goScene} onHome={goMap} />
  return (
    <Home course={course} passed={screen.passed} onScene={goScene} onReview={() => setScreen({ name: 'review' })} onLogout={onLogout} />
  )
}
