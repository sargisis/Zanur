import { Onest_400Regular } from '@expo-google-fonts/onest/400Regular'
import { Onest_600SemiBold } from '@expo-google-fonts/onest/600SemiBold'
import { Oswald_500Medium } from '@expo-google-fonts/oswald/500Medium'
import { Oswald_600SemiBold } from '@expo-google-fonts/oswald/600SemiBold'
import { useFonts } from 'expo-font'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { getCourses, getMe, logout, onSignedOut, type User } from './src/api'
import AuthScreen from './src/AuthScreen'
import { Problem } from './src/Cover'
import DeleteAccount from './src/DeleteAccount'
import ReviewScreen from './src/ReviewScreen'
import SceneScreen from './src/SceneScreen'
import Settings from './src/Settings'
import Tabs, { type Tab } from './src/Tabs'
import { night, Palette } from './src/theme'
import { Loading, Txt } from './src/ui'
import { useLoad } from './src/useLoad'

export default function App() {
  const [ready] = useFonts({ Onest_400Regular, Onest_600SemiBold, Oswald_500Medium, Oswald_600SemiBold })
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      {ready ? <Main /> : <View style={s.night} />}
    </SafeAreaProvider>
  )
}

// Кто вошёл, знает сервер.
function Main() {
  const { data: me, error, reload } = useLoad(getMe, 'me')

  useEffect(() => onSignedOut(reload), [reload])

  if (error) return <Problem error={error} onRetry={reload} />
  if (!me) return <Splash />
  if (!me.user) return <AuthScreen onDone={reload} />
  return <Lessons user={me.user} onLogout={() => logout().then(reload)} onDeleted={reload} />
}

function Splash() {
  return (
    <Palette value={night}>
      <StatusBar style="light" />
      <View style={s.night}>
        <Image source={require('./assets/night.png')} resizeMode="cover" style={s.sky} />
        <Txt kind="huge" color="accent">Zanur</Txt>
        <Txt>Поезд уже подходит</Txt>
      </View>
    </Palette>
  )
}

// passed - сцена, которую закончили только что: на карте поедет поезд.
type Screen =
  | { name: 'tabs'; tab: Tab; passed?: string }
  | { name: 'scene'; id: string }
  | { name: 'review' }
  | { name: 'settings' }
  | { name: 'delete' }

function Lessons({ user, onLogout, onDeleted }: { user: User; onLogout: () => Promise<void>; onDeleted: () => void }) {
  const { data: courses, error, reload } = useLoad(getCourses, 'courses')
  const [screen, setScreen] = useState<Screen>({ name: 'tabs', tab: 'home' })
  const goTab = useCallback((tab: Tab) => setScreen({ name: 'tabs', tab }), [])
  const goHome = useCallback(() => goTab('home'), [goTab])
  const goPassport = useCallback(() => goTab('passport'), [goTab])
  const goSettings = useCallback(() => setScreen({ name: 'settings' }), [])
  const goScene = (id: string) => setScreen({ name: 'scene', id })
  // Прошёл сцену - показываем карту, а не главную: там поезд едет к новой станции.
  const leaveScene = useCallback((passed?: string) => setScreen({ name: 'tabs', tab: passed ? 'map' : 'home', passed }), [])

  if (error) return <Problem error={error} onRetry={reload} />
  if (!courses) return <Loading />

  const course = courses[0] // выбор курса появится вместе со вторым курсом
  switch (screen.name) {
    case 'scene':
      // key: следующая сцена открывается заново, без остатков прошлой.
      return <SceneScreen key={screen.id} course={course} id={screen.id} onScene={goScene} onHome={leaveScene} />
    case 'review':
      return <ReviewScreen course={course} onScene={goScene} onHome={goHome} />
    case 'settings':
      return <Settings course={course} user={user} onBack={goPassport} onForm={reload} onLogout={onLogout} onDelete={() => setScreen({ name: 'delete' })} />
    case 'delete':
      return <DeleteAccount onDeleted={onDeleted} onBack={goSettings} />
    case 'tabs':
      return (
        <Tabs
          course={course}
          user={user}
          tab={screen.tab}
          passed={screen.passed}
          onTab={goTab}
          onScene={goScene}
          onReview={() => setScreen({ name: 'review' })}
          onSettings={goSettings}
        />
      )
  }
}

const s = StyleSheet.create({
  night: { flex: 1, alignItems: 'center', paddingTop: '77%', backgroundColor: night.bg },
  sky: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
})
