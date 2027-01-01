import { Pressable, StyleSheet, View } from 'react-native'
import type { Course, Home as HomeData } from './api'
import Cover from './Cover'
import { useColors } from './theme'
import { Button, Steps, Txt } from './ui'
import { plural } from './words'

type Props = { course: Course; home: HomeData; onScene: (id: string) => void; onReview: () => void; onMap: () => void }

// Главная: персонаж, который ждёт, и одна большая кнопка.
export default function Home({ course, home, onScene, onReview, onMap }: Props) {
  const { scenes } = home
  // Сцены открываются по порядку, поэтому первая непройденная - та, где человек сейчас.
  const current = scenes.find((scene) => scene.open && !scene.finished)
  const last = scenes[scenes.length - 1]
  return (
    <Cover course={course.id} image={(current ?? last).image} live part={0.59} menu>
      <Chip text={current ? `Глава ${current.chapter}` : `${scenes.length} из ${scenes.length}`} />
      <View style={s.grow} />
      <Txt kind={current ? 'huge' : 'title'} adjustsFontSizeToFit numberOfLines={1}>{current ? current.title : 'История пройдена'}</Txt>
      <Txt>{current ? current.teaser : 'На любую станцию можно приехать снова.'}</Txt>
      <View style={s.steps}>
        <Steps done={current ? current.line - 1 : scenes.length} total={current ? current.total : scenes.length} />
      </View>
      {current ? (
        <Button title={current.started ? 'Продолжить' : 'Начать'} onPress={() => onScene(current.id)} />
      ) : (
        <Button title="Открыть карту" onPress={onMap} />
      )}
      <Repeat home={home} onReview={onReview} />
    </Cover>
  )
}

function Chip({ text }: { text: string }) {
  return (
    <View style={s.chip}>
      <Txt kind="small" style={s.chipText}>{text}</Txt>
    </View>
  )
}

// Показываем переводы, а не сами слова: иначе ответ был бы виден ещё до вопроса.
function Repeat({ home, onReview }: { home: HomeData; onReview: () => void }) {
  const c = useColors()
  const { due, next, words } = home
  const more = due - next.length
  const title = due > 0 ? `Повторить ${due} ${plural(due, 'карточку', 'карточки', 'карточек')}` : words > 0 ? 'Повторять пока нечего' : 'Слова появятся после сцены'
  const note =
    due === 0 ? 'Вернём их, когда начнёшь забывать' : next.length === 0 ? 'Фразы из сцен' : next.join(', ') + (more > 0 ? ` и ещё ${more}` : '')
  return (
    <Pressable accessibilityRole="button" disabled={due === 0} onPress={onReview} style={[s.repeat, { backgroundColor: c.surface }]}>
      <View style={s.repeatText}>
        <Txt kind="bold">{title}</Txt>
        <Txt kind="small" color="muted" numberOfLines={2}>{note}</Txt>
      </View>
      {due > 0 && <Txt kind="bold" color="accent">Начать</Txt>}
    </Pressable>
  )
}

const s = StyleSheet.create({
  grow: { flexGrow: 1 },
  chip: { alignSelf: 'flex-start', marginTop: -50, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 16, backgroundColor: '#141b40cc' },
  chipText: { color: '#ffd79a' },
  steps: { flexDirection: 'row', paddingVertical: 4 },
  repeat: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, borderRadius: 16 },
  repeatText: { flex: 1 },
})
