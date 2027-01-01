import { useRef, useState } from 'react'
import { StyleSheet, View, type ScrollViewInstance } from 'react-native'
import { getHome, getReview, type Checked, type Course, type LineCard } from './api'
import AnswerForm, { type Outcome } from './AnswerForm'
import Cover, { Problem } from './Cover'
import ReviewSummary, { type Reviewed } from './ReviewSummary'
import Stage from './Stage'
import { Button, Loading, Translation, Txt } from './ui'
import { useBack } from './useBack'
import { useLoad } from './useLoad'
import { when } from './words'

type Props = { course: Course; onScene: (id: string) => void; onHome: () => void }

// Повторение: сначала слова, потом реплики по ступеням. Порядок решает сервер.
export default function ReviewScreen({ course, onScene, onHome }: Props) {
  const { data: review, error, reload } = useLoad(() => getReview(course.id), course.id)
  const [total, setTotal] = useState(0) // сколько карточек было в начале, для полоски прогресса
  const [done, setDone] = useState<Reviewed[]>([]) // что повторили, для итога
  const [checked, setChecked] = useState<Checked>() // последний ответ на эту карточку: от него зависит лицо
  const [image, setImage] = useState('train') // рисунок последней карточки, он же в итоге
  const scroll = useRef<ScrollViewInstance>(null)
  useBack(onHome)

  if (error) return <Problem error={error} onRetry={reload} onHome={onHome} />
  if (!review) return <Loading />
  if (review.left > total) setTotal(review.left)

  const { card, line } = review
  const now = card ?? line
  if (now && now.image !== image) setImage(now.image)

  async function next(item: string, outcome: Outcome, translation?: string) {
    setDone([...done, { ...outcome, item, translation }])
    await reload()
    setChecked(undefined)
    scroll.current?.scrollTo({ y: 0, animated: false })
  }

  function onChecked(result: Checked) {
    setChecked(result)
    setTimeout(() => scroll.current?.scrollToEnd(), 100) // разбор мог оказаться ниже экрана
  }

  if (!now && done.length === 0) return <Nothing course={course} next={review.next} onScene={onScene} onHome={onHome} />
  if (!now) {
    return (
      <Cover course={course.id} image={image} live part={0.45}>
        <Txt kind="title">На сегодня всё</Txt>
        <ReviewSummary items={done} />
        <Button title="На главную" onPress={onHome} />
      </Cover>
    )
  }

  // Верно - персонаж улыбается, ловушка или родное слово - сомневается.
  const level = checked?.verdict === 'correct' ? 1 : checked?.hint ? 2 : 0
  return (
    <Stage course={course.id} image={now.image} live level={level} done={total - review.left} total={total} onClose={onHome} scroll={scroll}>
      <View style={s.npc}>
        <Txt kind="small" color="accent">{now.scene}. {now.speaker}</Txt>
        {now.npc && <Txt kind="npc">{now.npc}</Txt>}
        {line && !card && <Translation key={line.id} text={line.npcTranslation} />}
      </View>
      {card ? (
        <>
          <View>
            <Txt color="muted">Как это сказать?</Txt>
            <Txt kind="heading">{card.translation}</Txt>
          </View>
          <AnswerForm
            key={card.word}
            course={course}
            base="/review"
            item={card.word}
            failed={card.failed}
            onChecked={onChecked}
            onNext={(outcome) => next(card.word, outcome, card.translation)}
          />
        </>
      ) : (
        line && (
          <>
            <Hint line={line} />
            <AnswerForm
              key={line.id}
              course={course}
              base="/review/lines"
              item={line.id}
              failed={line.failed}
              free={line.stage === 'free'}
              onChecked={onChecked}
              onNext={(outcome) => next(line.id, outcome)}
            />
          </>
        )
      )}
    </Stage>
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
    <Cover course={course.id} image="train" live part={0.59}>
      <Txt kind="title">Пока нечего повторять</Txt>
      <Txt color="muted">
        {next
          ? `Слова вернутся, когда ты начнёшь их забывать. Ближайшее - ${when(next)}.`
          : 'Слова появятся здесь, когда ты встретишь их в истории.'}
      </Txt>
      <Button title="Продолжить историю" onPress={play} />
      <Button kind="link" title="На главную" onPress={onHome} />
    </Cover>
  )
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
  npc: { gap: 4 },
})
