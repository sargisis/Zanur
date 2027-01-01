import { StatusBar } from 'expo-status-bar'
import { StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getHome, type Course } from './api'
import Map from './Map'
import { night, Palette } from './theme'
import { Button, Loading, Problem, Steps, Txt } from './ui'
import { useLoad } from './useLoad'

type Props = {
  course: Course
  passed?: string // сцена, которую закончили только что
  onScene: (id: string) => void
  onReview: () => void
  onLogout: () => void
}

// Главная: карта истории и карточка сцены, на которой человек остановился. На карте всегда ночь.
export default function Home({ course, passed, onScene, onReview, onLogout }: Props) {
  const edge = useSafeAreaInsets()
  const { data: home, error, reload } = useLoad(() => getHome(course.id), course.id)

  if (error) return <Problem error={error} onRetry={reload} />
  if (!home) return <Loading />

  // Сцены открываются по порядку, поэтому первая непройденная - та, где человек сейчас.
  const current = home.scenes.find((scene) => scene.open && !scene.finished)
  // Поезд едет, только если новая станция открылась прямо сейчас.
  const before = current && home.scenes[home.scenes.indexOf(current) - 1]
  const ride = !!passed && before?.id === passed && !current?.started
  return (
    <Palette value={night}>
      <StatusBar style="light" />
      <View style={s.screen}>
        <Map course={course} home={home} current={current} ride={ride} onScene={onScene} />

        <View style={[s.top, { top: edge.top + 8 }]} pointerEvents="none">
          <Txt kind="title">Zanur</Txt>
          <Txt kind="bold" style={s.course}>{course.name}</Txt>
        </View>

        <View style={[s.card, { paddingBottom: edge.bottom + 8 }]}>
          <Txt kind="title">{current ? current.title : 'История пройдена'}</Txt>
          <Txt color="muted">{current ? current.teaser : 'На любую станцию можно приехать снова.'}</Txt>
          {current && (
            <>
              <View style={s.steps}>
                <Steps done={current.line - 1} total={current.total} />
              </View>
              <Button title={current.started ? 'Продолжить' : 'Начать'} onPress={() => onScene(current.id)} />
            </>
          )}
          {home.due > 0 && (
            <View style={s.row}>
              <View style={s.due}>
                <Txt kind="bold">К повторению: {home.due}</Txt>
                <Txt kind="small" color="muted">Слова и фразы из сцен</Txt>
              </View>
              <Button kind="link" title="Повторить" onPress={onReview} />
            </View>
          )}
          <Button kind="link" title="Выйти" onPress={onLogout} />
        </View>
      </View>
    </Palette>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#1b2455' },
  top: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  course: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, overflow: 'hidden', backgroundColor: night.surface },
  card: { gap: 10, marginTop: -20, paddingTop: 16, paddingHorizontal: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: night.surface },
  steps: { flexDirection: 'row' },
  row: { flexDirection: 'row', alignItems: 'center' },
  due: { flex: 1 },
})
