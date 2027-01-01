import { ScrollView, StyleSheet, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { Course, Home, User } from './api'
import { Ink, Owner, Paper, Seal } from './Paper'
import { paper } from './theme'
import { Round, Txt } from './ui'
import { plural } from './words'

const inks = [paper.red, paper.blue, paper.green]
const turns = [-6, 5, -3, 7, -7]

// Паспорт: сколько проехал и печати станций. Назвал в финале своё имя - паспорт становится твоим.
export default function PassportTab({ course, home, user, onSettings }: { course: Course; home: Home; user: User; onSettings: () => void }) {
  const edge = useSafeAreaInsets()
  const done = home.scenes.filter((scene) => scene.finished).length
  const since = new Date(user.since * 1000).toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '')
  return (
    <ScrollView contentContainerStyle={[s.content, { paddingTop: edge.top + 14 }]}>
      <View style={s.top}>
        <Txt kind="title">Паспорт</Txt>
        <Round icon="settings" label="Настройки" onPress={onSettings} />
      </View>
      <Paper>
        <Owner course={course.id} label={home.name ? 'Владелец' : 'Имя в истории'} name={home.name ?? course.hero.name} note={`В пути с ${since}`} />
        <View style={s.totals}>
          <Total value={`${done} из ${home.scenes.length}`} name="станций" />
          <Total value={String(home.words)} name={plural(home.words, 'слово в памяти', 'слова в памяти', 'слов в памяти')} />
        </View>
        <Ink kind="bold">Печати станций</Ink>
        <View style={s.seals}>
          {home.scenes.map((scene, i) => (
            <View key={scene.id} style={s.cell}>
              {scene.finished ? (
                <Seal text={short(scene.title)} color={inks[i % inks.length]} size={short(scene.title).length > 7 ? 13 : 17} turn={turns[i % turns.length]} />
              ) : (
                <View style={s.empty} accessibilityLabel={`Станция ${i + 1}: впереди`}>
                  <Ink kind="bold" color="number">{i + 1}</Ink>
                </View>
              )}
            </View>
          ))}
        </View>
      </Paper>
    </ScrollView>
  )
}

// На печать влезает одно слово: «Ночной поезд» - «Поезд».
const short = (title: string) => title.split(' ').pop()!

function Total({ value, name }: { value: string; name: string }) {
  return (
    <View style={s.total}>
      <Ink kind="name">{value}</Ink>
      <Ink color="muted">{name}</Ink>
    </View>
  )
}

const s = StyleSheet.create({
  content: { gap: 14, paddingHorizontal: 20, paddingBottom: 24 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totals: { flexDirection: 'row', gap: 10 },
  total: { flex: 1, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: paper.box },
  seals: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '33.33%', height: 72, alignItems: 'center', justifyContent: 'center' },
  empty: { width: 54, height: 54, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderStyle: 'dashed', borderColor: paper.empty, borderRadius: 27 },
})
