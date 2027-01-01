import { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler, KeyboardAvoidingView, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getScene, restartScene, type Checked, type Course, type Scene } from './api'
import AnswerForm from './AnswerForm'
import Passport from './Passport'
import Picture from './Picture'
import { useColors } from './theme'
import { Bar, Button, Card, Loading, Problem, Translation, Txt } from './ui'
import { useLoad } from './useLoad'

type Props = { course: Course; id: string; onScene: (id: string) => void; onHome: (passed?: string) => void }

export default function SceneScreen({ course, id, onScene, onHome }: Props) {
  const c = useColors()
  const { height } = useWindowDimensions()
  const { data: scene, error, reload } = useLoad(() => getScene(course.id, id), id)
  const [checked, setChecked] = useState<Checked>() // последний ответ на текущую реплику
  const scroll = useRef<ScrollViewInstance>(null)
  const played = useRef(false) // прошли хоть реплику сейчас, а не просто открыли старый итог

  // Сцену только что прошли: на карте поезд поедет к следующей станции.
  const goHome = useCallback(() => onHome(scene?.finished && played.current ? id : undefined), [scene, id, onHome])

  // Кнопка «Назад» на Android ведёт к станциям, а не закрывает приложение.
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      goHome()
      return true
    })
    return () => back.remove()
  }, [goHome])

  if (error) return <Problem error={error} onRetry={reload} onHome={goHome} />
  if (!scene) return <Loading />

  async function restart() {
    await restartScene(course.id, id).catch(() => {}) // если связи нет, об этом скажет reload
    await reload()
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  async function next() {
    played.current = true
    await reload()
    setChecked(undefined)
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  const line = scene.line
  // Поверили - персонаж улыбается. Среди своих шкалы нет, и лицо отвечает на сами слова.
  const mood = checked?.verdict === 'correct' ? 1 : checked?.hint ? 2 : 0
  const level = scene.believed ? 1 : scene.home ? mood : (checked?.suspicion ?? scene.suspicion)
  // После ловушки персонаж говорит своё, а не повторяет вопрос.
  const says = checked?.reaction ?? line
  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]}>
      <Bar onBack={goHome} done={scene.finished ? scene.total : scene.number - 1} total={scene.total} />
      {/* Рисунок не прокручивается: лицо персонажа всегда на виду. */}
      <Picture course={course.id} image={scene.image} live={scene.live} level={level} style={{ height: Math.min(264, height * 0.3) }} />

      <KeyboardAvoidingView behavior="padding" style={s.screen}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          {line && says ? (
            <>
              {scene.number === 1 && !checked && <Txt>{scene.intro}</Txt>}
              <View style={s.npc}>
                <View style={s.row}>
                  <Txt kind="small" color="muted">{line.speaker}</Txt>
                  {!scene.home && <Suspicion level={level} />}
                </View>
                <Txt kind="npc" accessibilityLiveRegion="polite">{says.npc}</Txt>
                <Translation key={says.npc} text={says.npcTranslation} />
              </View>
              {line.newWords.length > 0 && !checked && (
                <View style={[s.words, { backgroundColor: c.accentLight }]}>
                  <Txt kind="small" color="muted">{line.newWords.length > 1 ? 'Новые слова' : 'Новое слово'}</Txt>
                  {line.newWords.map((w) => (
                    <Txt kind="bold" key={w.text}>{w.text} - {w.translation}</Txt>
                  ))}
                </View>
              )}
              <Txt>Скажи: <Txt kind="bold">«{line.task}»</Txt></Txt>
              <AnswerForm
                key={line.id}
                course={course}
                base={'/scenes/' + id}
                item={line.id}
                tiles={line.tiles.length > 0 ? line.tiles : undefined}
                home={scene.home}
                onChecked={(result) => {
                  setChecked(result)
                  setTimeout(() => scroll.current?.scrollToEnd(), 100) // разбор мог оказаться ниже экрана
                }}
                onNext={next}
              />
            </>
          ) : (
            <Finished course={course} scene={scene} onScene={onScene} onHome={goHome} onRestart={restart} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

// Итог сцены: паспорт со штампом, развязка и чему научился.
type FinishedProps = { course: Course; scene: Scene; onScene: (id: string) => void; onHome: () => void; onRestart: () => void }

function Finished({ course, scene, onScene, onHome, onRestart }: FinishedProps) {
  const next = scene.next
  return (
    <>
      <Passport course={course} scene={scene.title} believed={!!scene.believed} home={scene.home} name={scene.name} />
      {scene.believed && (
        <View style={s.npc}>
          <Txt kind="npc">{scene.believed.npc}</Txt>
          <Translation text={scene.believed.npcTranslation} />
        </View>
      )}
      <Txt>{scene.ending}</Txt>
      <Card tone="good">
        <Txt kind="bold" color="good">Теперь ты можешь</Txt>
        <Txt>{scene.skills}</Txt>
      </Card>
      <Card tone="plain">
        <Txt kind="bold">{next ? 'До следующей сцены' : 'Попробуй в жизни'}</Txt>
        <Txt>{scene.practice}</Txt>
      </Card>
      {next && <Button title={`Следующая сцена: ${next.title}`} onPress={() => onScene(next.id)} />}
      <Button kind={next ? 'link' : 'main'} title="На главную" onPress={onHome} />
      <Button kind="link" title="Пройти ещё раз" onPress={onRestart} />
    </>
  )
}

// Шкала подозрения: четыре деления, красные заполнены.
function Suspicion({ level }: { level: number }) {
  const c = useColors()
  return (
    <View style={s.suspicion} accessible accessibilityLabel={`Подозрение: ${level} из 4`}>
      <Txt kind="small" color={level > 0 ? 'bad' : 'muted'}>Подозрение </Txt>
      {[1, 2, 3, 4].map((n) => (
        <View key={n} style={[s.mark, { backgroundColor: n <= level ? c.bad : c.line }]} />
      ))}
    </View>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, gap: 12, padding: 20, paddingTop: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  npc: { gap: 4 },
  words: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 14, rowGap: 4, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14 },
  suspicion: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  mark: { width: 12, height: 12, borderRadius: 3 },
})
