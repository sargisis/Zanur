import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import type { Outcome } from './AnswerForm'
import { useColors } from './theme'
import { Card, Txt } from './ui'

// Слово или фраза, которую повторили в этом занятии. У фразы перевода нет.
export type Reviewed = Outcome & { item: string; translation?: string }

// Итог повторения: без счёта и оценок, трудное сначала. Живёт, пока открыт экран.
export default function ReviewSummary({ items }: { items: Reviewed[] }) {
  const hard = items.filter((i) => i.result === 'hard')
  const remembered = items.filter((i) => i.result === 'remembered')
  return (
    <>
      <Txt color="muted">
        {hard.length > 0 ? 'Трудное вернётся раньше остального.' : 'Слова и фразы вернутся, когда ты начнёшь их забывать.'}
      </Txt>
      {/* Попал в ловушку: объяснение важнее самого слова. */}
      {hard.filter((i) => i.hint).map((i) => (
        <Card tone="bad" key={i.item}>
          <Txt kind="title" color="bad">{i.answer}</Txt>
          {i.translation && <Txt>{i.translation}</Txt>}
          <Txt>{i.hint}</Txt>
        </Card>
      ))}
      <List title="Трудное" items={hard.filter((i) => !i.hint)} />
      <List title="Вернётся завтра" items={items.filter((i) => i.result === 'tomorrow')} />
      {/* Длинный список свёрнут: после большого повторения он занял бы несколько экранов. */}
      <List title="Вспомнил сам" items={remembered} folded={remembered.length > 6} />
    </>
  )
}

function List({ title, items, folded = false }: { title: string; items: Reviewed[]; folded?: boolean }) {
  const c = useColors()
  const [open, setOpen] = useState(!folded)
  if (items.length === 0) return null
  return (
    <View style={s.list}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} onPress={() => setOpen(!open)}>
        <Txt kind="bold" color="accent">{open ? '▾' : '▸'} {title}: {items.length}</Txt>
      </Pressable>
      {open && (
        <View style={[s.rows, { backgroundColor: c.surface }]}>
          {items.map((i, n) => (
            <View key={i.item} style={[s.row, n > 0 && { borderTopWidth: 1, borderColor: c.line }]}>
              <Txt kind="bold" style={s.word}>{i.answer}</Txt>
              {i.translation && <Txt color="muted" style={s.word}>{i.translation}</Txt>}
            </View>
          ))}
        </View>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  list: { gap: 8 },
  rows: { paddingHorizontal: 20, paddingVertical: 4, borderRadius: 20 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 11 },
  word: { flexShrink: 1 },
})
