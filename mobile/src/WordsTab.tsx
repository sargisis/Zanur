import { useState } from 'react'
import { Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { fileUrl, getWords, type Course, type Home, type KnownWord } from './api'
import Cover, { Problem } from './Cover'
import { useEdge } from './edge'
import { useColors } from './theme'
import { Button, Card, Loading, Segments, Txt } from './ui'
import { useLoad } from './useLoad'
import { when } from './words'

type Props = { course: Course; home: Home; onReview: () => void; onHome: () => void }

// Словарь: все слова, которые человек встретил, по сценам.
export default function WordsTab({ course, home, onReview, onHome }: Props) {
  const c = useColors()
  const edge = useSafeAreaInsets()
  const { data: words, error, reload } = useLoad(() => getWords(course.id), course.id)
  const [view, setView] = useState(1)
  const [shown, setShown] = useState<KnownWord>() // слово, открытое на листе

  if (error) return <Problem error={error} onRetry={reload} />
  if (!words) return <Loading />
  if (words.length === 0) {
    return (
      <Cover course={course.id} image={home.scenes[0].image} live part={0.59} menu>
        <Txt kind="title">Слов пока нет</Txt>
        <Txt color="muted">Они появятся сами после первой сцены. Учить список не придётся.</Txt>
        <Button title="К истории" onPress={onHome} />
      </Cover>
    )
  }

  const today = words.filter((w) => w.due * 1000 <= Date.now())
  const hard = words.filter((w) => w.hard)
  const list = [today, words, hard][view]
  // Последние сцены сверху: эти слова свежее.
  const places = [...new Set(list.map((w) => w.scene))].reverse()
  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={[s.content, { paddingTop: edge.top + 14 }]}>
        <Txt kind="title">Слова</Txt>
        <Segments names={[`Сегодня ${today.length}`, `Все ${words.length}`, 'Трудные']} chosen={view} onChoose={setView} />
        {list.length === 0 && (
          <Txt color="muted">{view === 0 ? 'На сегодня всё. Слова вернутся, когда начнёшь их забывать.' : 'Трудных слов нет.'}</Txt>
        )}
        {places.map((id) => {
          const here = list.filter((w) => w.scene === id)
          return (
            <View key={id}>
              <View style={s.place}>
                <Image source={{ uri: fileUrl(course.id, here[0].image + '.face.png') }} style={[s.face, { backgroundColor: c.surface }]} />
                <Txt kind="heading">{here[0].title}</Txt>
              </View>
              {here.map((w) => (
                <Pressable key={w.text} accessibilityRole="button" onPress={() => setShown(w)} style={[s.row, { borderColor: c.line }]}>
                  <Txt kind="bold" style={s.shrink}>{w.text}</Txt>
                  <Txt color="muted" style={s.grow} numberOfLines={1}>{w.translation}</Txt>
                  <Txt kind="small" color={when(w.due) === 'сегодня' ? 'accent' : 'muted'}>{when(w.due)}</Txt>
                </Pressable>
              ))}
            </View>
          )
        })}
      </ScrollView>
      {home.due > 0 && (
        <View style={s.bottom}>
          <Button title={`Повторить: ${home.due}`} onPress={onReview} />
        </View>
      )}
      {shown && <WordSheet course={course} word={shown} onClose={() => setShown(undefined)} />}
    </View>
  )
}

function WordSheet({ course, word, onClose }: { course: Course; word: KnownWord; onClose: () => void }) {
  const c = useColors()
  const edge = useEdge(c.surface)
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Закрыть" onPress={onClose} style={s.shade} />
      <View style={[s.sheet, { backgroundColor: c.surface, paddingBottom: edge.bottom + 14 }]}>
        <View style={[s.handle, { backgroundColor: c.step }]} />
        <View>
          <Txt kind="title">{word.text}</Txt>
          <Txt color="muted">{word.translation}</Txt>
        </View>
        {word.trap && (
          <Card tone="bad">
            <Txt kind="small" color="bad">Не путай</Txt>
            <Txt>{word.trap}</Txt>
          </Card>
        )}
        <View style={s.met}>
          <Image source={{ uri: fileUrl(course.id, word.image + '.face.png') }} style={s.face} />
          <View style={s.grow}>
            <Txt kind="bold">«{word.phrase}»</Txt>
            <Txt kind="small" color="muted">{word.title}. {word.speaker}</Txt>
          </View>
        </View>
        <Txt kind="small" color="accent">Вернётся {when(word.due)}</Txt>
        <Button title="Понятно" onPress={onClose} />
      </View>
    </Modal>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 16, paddingHorizontal: 20, paddingBottom: 24 },
  place: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 4 },
  face: { width: 44, height: 44, borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, borderBottomWidth: 1 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
  bottom: { paddingHorizontal: 20, paddingVertical: 10 },
  shade: { flex: 1, backgroundColor: '#070b22a8' },
  sheet: { gap: 14, marginTop: -24, paddingHorizontal: 20, paddingTop: 14, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3 },
  met: { flexDirection: 'row', alignItems: 'center', gap: 12 },
})
