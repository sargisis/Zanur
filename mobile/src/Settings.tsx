import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { chooseForm, type Course, type User } from './api'
import { useEdge } from './edge'
import { recall, remember } from './memory'
import { useColorScheme } from './scheme'
import { chooseTheme, useColors } from './theme'
import { Button, Round, Segments, Toggle, Txt } from './ui'
import { useBack } from './useBack'

type Props = { course: Course; user: User; onBack: () => void; onForm: () => Promise<void>; onLogout: () => Promise<void>; onDelete: () => void }

export default function Settings({ course, user, onBack, onForm, onLogout, onDelete }: Props) {
  const c = useColors()
  const dark = useColorScheme() === 'dark'
  const [writing, setWriting] = useState(() => recall('writing') === 'yes') // тот же выбор, что кнопка в сцене
  const [problem, setProblem] = useState('') // не удалось выйти или сменить форму
  useBack(onBack)

  function choose(i: number) {
    remember('writing', i === 1 ? 'yes' : 'no')
    setWriting(i === 1)
  }

  const forms = course.forms
  const form = Math.max(forms.findIndex((f) => f.id === course.form), 0) // не выбирал - первая

  // Реплики приходят с сервера уже в нужной форме, поэтому курс загружаем заново.
  async function changeForm(i: number) {
    if (i === form) return
    setProblem('')
    try {
      await chooseForm(course.id, forms[i].id)
      await onForm()
    } catch (e) {
      setProblem((e as Error).message)
    }
  }

  useEdge(c.bg)
  const list = [s.list, { backgroundColor: c.surface }]
  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]}>
      <ScrollView contentContainerStyle={s.content}>
        <Round icon="back" label="Назад" onPress={onBack} />
        <Txt kind="title">Настройки</Txt>
        <View style={list}>
          <View style={[s.row, s.line, { borderColor: c.line }]}>
            <Txt>Почта</Txt>
            <Txt kind="small" color="muted" style={s.value}>{user.email}</Txt>
          </View>
          <View style={s.row}>
            <Txt>Язык истории</Txt>
            <Txt kind="small" color="muted">{course.name}</Txt>
          </View>
        </View>
        {forms.length > 0 && (
          <>
            <Txt kind="bold">Как о тебе говорить</Txt>
            <Segments names={forms.map((f) => f.name)} chosen={form} onChoose={changeForm} />
          </>
        )}
        <Txt kind="bold">Как отвечать</Txt>
        <Segments names={['Плитки', 'Писать']} chosen={writing ? 1 : 0} onChoose={choose} />
        <View style={list}>
          <View style={s.row}>
            <Txt>Тёмное оформление</Txt>
            <Toggle label="Тёмное оформление" on={dark} onChange={(on) => chooseTheme(on ? 'dark' : 'light')} />
          </View>
        </View>
        {problem !== '' && <Txt color="bad" accessibilityRole="alert">{problem}</Txt>}
        <View>
          <Button kind="link" title="Выйти" onPress={() => onLogout().catch((e: Error) => setProblem(e.message))} />
          <Button kind="dangerLink" title="Удалить паспорт" onPress={onDelete} />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, paddingHorizontal: 20, paddingTop: 5, paddingBottom: 20 },
  list: { paddingHorizontal: 16, borderRadius: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16, minHeight: 54 },
  line: { borderBottomWidth: 1 },
  value: { flexShrink: 1 },
})
