import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import type { Outcome } from './AnswerForm'
import { useColors } from './theme'
import { Card, Txt } from './ui'
import { when } from './words'

// Слово или фраза, которую повторили в этом занятии. У фразы перевода нет.
export type Reviewed = Outcome & { item: string; translation?: string }

const SHORT = 5 // длинный итог свёрнут: после большого повторения он занял бы несколько экранов

// Итог повторения: без счёта и оценок, трудное сначала. Живёт, пока открыт экран.
export default function ReviewSummary({ items }: { items: Reviewed[] }) {
  const c = useColors()
  const [all, setAll] = useState(false)
  const order = { hard: 0, tomorrow: 1, remembered: 2 }
  const sorted = [...items].sort((a, b) => order[a.result] - order[b.result])
  const trapped = sorted.filter((i) => i.result === 'hard' && i.hint)
  const list = all ? sorted : sorted.slice(0, SHORT)
  return (
    <>
      <Txt>{items.some((i) => i.result === 'hard') ? 'Трудное вернётся раньше остального.' : 'Вернём, когда начнёшь забывать.'}</Txt>
      {/* Попал в ловушку: объяснение важнее самого слова. */}
      {trapped.map((i) => (
        <Card tone="bad" key={i.item}>
          <Txt kind="heading" color="bad">{i.answer}</Txt>
          <Txt>{i.hint}</Txt>
        </Card>
      ))}
      <View style={[s.list, { backgroundColor: c.surface }]}>
        {list.map((i) => {
          const hard = i.result === 'hard'
          return (
            <View key={i.item} style={s.row}>
              <Txt kind="bold" color={hard ? 'bad' : 'ink'} style={s.shrink}>{i.answer}</Txt>
              <Txt color="muted" style={s.grow} numberOfLines={1}>{i.translation}</Txt>
              {i.due && <Txt kind="small" color={hard ? 'bad' : 'muted'}>{when(i.due)}</Txt>}
            </View>
          )
        })}
        {!all && sorted.length > SHORT && (
          <Pressable accessibilityRole="button" onPress={() => setAll(true)} style={s.row}>
            <Txt kind="small" color="accent">И ещё {sorted.length - SHORT}</Txt>
          </Pressable>
        )}
      </View>
    </>
  )
}

const s = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingVertical: 4, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
})
