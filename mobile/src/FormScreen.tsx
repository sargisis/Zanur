import { useState } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import { chooseForm, type Course } from './api'
import Cover from './Cover'
import { night, Palette, useColors } from './theme'
import { Button, Txt } from './ui'

// «Он» или «она»: от этого меняются слова в репликах. Передумать можно в настройках.
export default function FormScreen({ course, onDone }: { course: Course; onDone: () => void }) {
  return (
    <Palette value={night}>
      <Choice course={course} onDone={onDone} />
    </Palette>
  )
}

function Choice({ course, onDone }: { course: Course; onDone: () => void }) {
  const c = useColors()
  const [form, setForm] = useState(course.form || course.forms[0].id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function save() {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await chooseForm(course.id, form)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  return (
    <Cover live image="train" part={0.45}>
      <Txt kind="title">Как о тебе говорить?</Txt>
      <Txt color="muted">От этого меняются слова. Передумать можно в настройках.</Txt>
      <View style={s.list} accessibilityRole="radiogroup">
        {course.forms.map(({ id, name, example }) => {
          const on = id === form
          return (
            <Pressable
              key={id}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => setForm(id)}
              style={[s.option, { backgroundColor: on ? c.accentLight : c.surface, borderColor: on ? c.accent : c.line }]}
            >
              <View style={s.text}>
                <Txt kind="heading">{name}</Txt>
                <Txt color="muted">«{example}»</Txt>
              </View>
              {on && <Txt kind="npc" color="accent">✓</Txt>}
            </Pressable>
          )
        })}
      </View>
      {error !== '' && <Txt color="bad" accessibilityRole="alert">{error}</Txt>}
      <View style={s.grow} />
      <Button title="Дальше" disabled={busy} onPress={save} />
    </Cover>
  )
}

const s = StyleSheet.create({
  list: { gap: 12, marginTop: 8 },
  option: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 12, borderWidth: 2, borderRadius: 16 },
  text: { flex: 1 },
  grow: { flexGrow: 1, maxHeight: 84 },
})
