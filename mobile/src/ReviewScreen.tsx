import { useEffect, useRef, useState } from 'react'
import { BackHandler, Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, View, useWindowDimensions, type ScrollViewInstance } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getHome, getReview, type Course, type LineCard } from './api'
import AnswerForm, { type Outcome } from './AnswerForm'
import Picture from './Picture'
import ReviewSummary, { type Reviewed } from './ReviewSummary'
import { useColors } from './theme'
import { Bar, Button, Loading, Problem, Translation, Txt } from './ui'
import { useLoad } from './useLoad'

type Props = { course: Course; onScene: (id: string) => void; onHome: () => void }

// Повторение: сначала слова, потом реплики по ступеням. Порядок решает сервер.
export default function ReviewScreen({ course, onScene, onHome }: Props) {
  const c = useColors()
  const { height } = useWindowDimensions()
  const { data: review, error, reload } = useLoad(() => getReview(course.id), course.id)
  const [total, setTotal] = useState(0) // сколько карточек было в начале, для полоски прогресса
  const [done, setDone] = useState<Reviewed[]>([]) // что повторили, для итога
  const scroll = useRef<ScrollViewInstance>(null)

  // Открылась клавиатура: вопрос, поле и кнопка встают прямо над ней.
  useEffect(() => {
    const keyboard = Keyboard.addListener('keyboardDidShow', () => scroll.current?.scrollToEnd())
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      onHome()
      return true
    })
    return () => {
      keyboard.remove()
      back.remove()
    }
  }, [onHome])

  if (error) return <Problem error={error} onRetry={reload} onHome={onHome} />
  if (!review) return <Loading />
  if (review.left > total) setTotal(review.left)

  const { card, line } = review
  const now = card ?? line

  async function next(item: string, outcome: Outcome, translation?: string) {
    setDone([...done, { ...outcome, item, translation }])
    await reload()
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  const showResult = () => setTimeout(() => scroll.current?.scrollToEnd(), 100) // разбор мог оказаться ниже экрана

  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]}>
      <Bar onBack={onHome} done={total - review.left} total={now ? total : 0} />
      <KeyboardAvoidingView behavior="padding" style={s.screen}>
        <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          {now && (
            <View style={[s.card, { backgroundColor: c.surface }]}>
              <Picture course={course.id} image={now.image} style={{ height: Math.min(220, height * 0.24) }} />
              <View style={s.cardText}>
                <Txt kind="small" color="muted">{now.scene}. {now.speaker}</Txt>
                {now.npc && <Txt kind={line ? 'npc' : 'bold'}>{now.npc}</Txt>}
                {line && <Translation key={line.id} text={line.npcTranslation} />}
              </View>
            </View>
          )}

          {card && (
            <>
              <View>
                <Txt color="muted">Как это сказать?</Txt>
                <Txt kind="title">{card.translation}</Txt>
              </View>
              <AnswerForm
                key={card.word}
                course={course}
                base="/review"
                item={card.word}
                failed={card.failed}
                onChecked={showResult}
                onNext={(outcome) => next(card.word, outcome, card.translation)}
              />
            </>
          )}

          {!card && line && (
            <>
              <Hint line={line} />
              <AnswerForm
                key={line.id}
                course={course}
                base="/review/lines"
                item={line.id}
                failed={line.failed}
                free={line.stage === 'free'}
                onChecked={showResult}
                onNext={(outcome) => next(line.id, outcome)}
              />
            </>
          )}

          {!now && done.length > 0 && (
            <>
              <Txt kind="title">На сегодня всё</Txt>
              <ReviewSummary items={done} />
              <View style={s.bottom}>
                <Button title="На главную" onPress={onHome} />
              </View>
            </>
          )}

          {!now && done.length === 0 && <Nothing course={course} next={review.next} onScene={onScene} onHome={onHome} />}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

// Карточек нет: например, всё уже повторили на сайте.
function Nothing({ course, next, onScene, onHome }: Props & { next?: number }) {
  async function play() {
    const home = await getHome(course.id).catch(() => undefined)
    const scene = home?.scenes.find((one) => one.open && !one.finished)
    if (scene) onScene(scene.id)
    else onHome()
  }
  return (
    <>
      <Txt kind="title">Пока нечего повторять</Txt>
      <Txt color="muted">
        {next
          ? `Слова вернутся, когда ты начнёшь их забывать. Ближайшее - ${when(new Date(next * 1000))}.`
          : 'Слова появятся здесь, когда ты встретишь их в истории.'}
      </Txt>
      <View style={s.bottom}>
        <Button title="Продолжить историю" onPress={play} />
        <Button kind="link" title="На главную" onPress={onHome} />
      </View>
    </>
  )
}

// Сегодня и завтра называем словом, дальше датой.
function when(date: Date) {
  const now = new Date()
  const day = (add: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + add).toDateString()
  if (date.toDateString() === day(0)) return 'сегодня, чуть позже'
  if (date.toDateString() === day(1)) return 'завтра'
  return date.toLocaleDateString('ru', { day: 'numeric', month: 'long' })
}

// Чем выше ступень, тем меньше подсказки: готовая фраза, ситуация, ничего.
function Hint({ line }: { line: LineCard }) {
  switch (line.stage) {
    case 'translation':
      return <Txt>Скажи: <Txt kind="bold">«{line.task}»</Txt></Txt>
    case 'situation':
      return <Txt>{line.situation}</Txt>
    case 'free':
      return <Txt color="muted">Ответь сам, без подсказки.</Txt>
  }
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, gap: 14, padding: 20, paddingTop: 8 },
  card: { borderRadius: 20, overflow: 'hidden' },
  cardText: { gap: 4, paddingHorizontal: 20, paddingVertical: 14 },
  bottom: { gap: 4, marginTop: 'auto' },
})
