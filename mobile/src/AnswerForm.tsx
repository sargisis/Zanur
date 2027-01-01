import { useRef, useState } from 'react'
import { Keyboard, Pressable, StyleSheet, TextInput, View, type TextInputInstance } from 'react-native'
import { reveal, sendAnswer, type Checked, type Course } from './api'
import { recall, remember } from './memory'
import { font, useColors } from './theme'
import { Button, Card, Txt } from './ui'
import { when } from './words'

// Чем кончилась карточка повторения, для итога в конце.
export type Outcome = {
  answer: string
  result: 'remembered' | 'hard' | 'tomorrow' // tomorrow - без подсказки открыл ответ, это не ошибка
  hint?: string // объяснение ловушки, если в неё попал
  due?: number // когда вернётся
}

type Props = {
  course: Course
  base: string // "/scenes/s0", "/review" или "/review/lines"
  item: string // реплика или слово, на которое отвечаем
  tiles?: string[] // если есть, ответ можно собрать из плиток
  home?: boolean // герой среди своих: про легенду не говорим
  free?: boolean // подсказки нет: неузнанный ответ не считаем ошибкой
  failed?: boolean // на этой карточке уже ошибались до того, как экран открыли
  onChecked?: (checked: Checked) => void // сцена меняет шкалу, лицо и реплику персонажа
  onNext: (outcome: Outcome) => Promise<void> // заканчивается, когда следующая карточка загружена
}

// Ответ, разбор ошибки и переход дальше. Общее для сцены и повторения. Порядок тот же, что в AnswerForm.tsx на сайте.
// Для новой реплики компонент создаётся заново (key в родителе), поэтому всё само очищается.
export default function AnswerForm({ course, base, item, tiles, home, free, failed = false, onChecked, onNext }: Props) {
  const c = useColors()
  const [typed, setTyped] = useState('')
  const [picked, setPicked] = useState<number[]>([]) // номера плиток по порядку: слова могут повторяться
  const [writing, setWriting] = useState(() => recall('writing') === 'yes') // выбор помним и для следующих реплик
  const [checked, setChecked] = useState<Checked>()
  const [fixing, setFixing] = useState(false) // разбор ошибки прочитан, человек меняет ответ
  const [hard, setHard] = useState(failed) // ошибался на этой карточке
  const [hint, setHint] = useState<string>()
  const [sent, setSent] = useState('') // последний проверенный ответ
  const [due, setDue] = useState<number>() // когда вернётся карточка повторения
  const [shown, setShown] = useState('') // ответ после «Показать ответ»
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const input = useRef<TextInputInstance>(null)
  const cursor = useRef({ start: 0, end: 0 })

  const review = base.startsWith('/review')
  const useTiles = tiles !== undefined && !writing
  const bad = checked?.verdict === 'foreign' || checked?.verdict === 'trap'
  const text = useTiles ? picked.map((i) => tiles[i]).join(' ') : typed

  // Пока один запрос не закончился, второй не отправляем: кнопку легко нажать дважды.
  async function send(action: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(false)
  }

  // Сервер считает так же: опечатка не ошибка, а неузнанный ответ без подсказки мог быть верным.
  function note({ verdict, hint }: Checked) {
    if (verdict === 'foreign' || verdict === 'trap' || (verdict === 'wrong' && !free)) setHard(true)
    if (hint) setHint(hint)
  }

  function next() {
    const answer = shown || checked?.answer || ''
    const outcome: Outcome =
      hard || (shown && !free) ? { answer, result: 'hard', hint, due } : { answer, result: shown ? 'tomorrow' : 'remembered', due }
    send(() => onNext(outcome)) // через send, чтобы второе нажатие не засчитало карточку дважды
  }

  function submit() {
    // Тот же ответ второй раз не отправляем, иначе подозрение вырастет за одну ошибку дважды.
    if (!text.trim() || text === sent) return
    Keyboard.dismiss()
    send(async () => {
      const result = await sendAnswer(course.id, base, item, text)
      setChecked(result)
      setDue(result.due)
      note(result)
      setFixing(false)
      setSent(text)
      onChecked?.(result)
    })
  }

  // «Исправить» возвращает плитки, а слово, которое тебя выдало, убирает из ответа.
  function fix() {
    setFixing(true)
    if (bad) setPicked(picked.filter((i) => tiles?.[i].toLowerCase() !== checked?.word))
    input.current?.focus()
  }

  function change(next: { typed?: string; picked?: number[] }) {
    if (next.typed !== undefined) setTyped(next.typed)
    if (next.picked) setPicked(next.picked)
    setFixing(true)
  }

  function toggle(i: number) {
    change({ picked: picked.includes(i) ? picked.filter((p) => p !== i) : [...picked, i] })
  }

  // Буква встаёт туда, где курсор.
  function insert(letter: string) {
    const { start, end } = cursor.current
    change({ typed: typed.slice(0, start) + letter + typed.slice(end) })
    cursor.current = { start: start + letter.length, end: start + letter.length }
  }

  function switchMode() {
    remember('writing', writing ? 'no' : 'yes')
    setWriting(!writing)
    setChecked(undefined)
    setFixing(false)
  }

  const go = <Button title="Продолжить" disabled={busy} onPress={next} />

  if (checked?.verdict === 'correct' || shown) {
    return (
      <View style={s.form}>
        <Card tone={shown ? 'accent' : 'good'}>
          <Txt kind="bold" color={shown ? 'ink' : 'good'}>{shown ? 'Правильный ответ' : 'Верно'}</Txt>
          <Txt kind="heading" color={shown ? 'ink' : 'good'}>{shown || checked?.answer}</Txt>
        </Card>
        {due && <Txt kind="small" color="muted">Вернётся {when(due)}</Txt>}
        {!shown && <SayAloud sound={checked?.sound} />}
        {error !== '' && <Txt color="bad">{error}</Txt>}
        <View style={s.actions}>{go}</View>
      </View>
    )
  }

  // Подозрение выросло: сначала лишний вопрос, к этой реплике история вернётся сама.
  if (checked?.pressure) {
    return (
      <View style={s.form}>
        <Mistake checked={checked} home={home} />
        {error !== '' && <Txt color="bad">{error}</Txt>}
        <View style={s.actions}>{go}</View>
      </View>
    )
  }

  const reading = checked !== undefined && !fixing // человек читает разбор, выбирать пока не из чего
  const badWord = bad && reading ? checked.word : undefined
  return (
    <View style={s.form}>
      {useTiles ? (
        <>
          <View style={[s.answer, { borderColor: badWord ? c.bad : c.accent }]} accessibilityLabel="Твой ответ">
            {picked.length === 0 && <Txt color="muted">Собери ответ из слов</Txt>}
            {picked.map((i) => (
              <Tile key={i} word={tiles[i]} look={tiles[i].toLowerCase() === badWord ? 'bad' : 'picked'} onPress={() => toggle(i)} />
            ))}
          </View>
          {!reading && (
            <View style={s.tiles}>
              {tiles.map((word, i) => (
                <Tile key={i} word={word} look={picked.includes(i) ? 'used' : 'free'} onPress={() => toggle(i)} />
              ))}
            </View>
          )}
        </>
      ) : (
        <>
          <TextInput
            ref={input}
            style={[s.input, { color: c.ink, backgroundColor: c.surface, borderColor: bad && reading ? c.bad : c.line }]}
            placeholder="Твой ответ"
            placeholderTextColor={c.muted}
            accessibilityLabel="Твой ответ"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            spellCheck={false}
            maxLength={300}
            returnKeyType="done"
            value={typed}
            onChangeText={(value) => change({ typed: value })}
            onSelectionChange={(e) => {
              cursor.current = e.nativeEvent.selection
            }}
            onSubmitEditing={submit}
          />
          <View style={s.tiles}>
            {course.keys.map((k) => (
              <Tile key={k} word={k} look="free" onPress={() => insert(k)} />
            ))}
          </View>
        </>
      )}

      {checked && <Mistake checked={checked} home={home} free={free} />}
      {error !== '' && <Txt color="bad" accessibilityRole="alert">{error}</Txt>}

      <View style={s.actions}>
        {reading ? (
          <Button title="Исправить" kind={bad ? 'danger' : 'main'} onPress={fix} />
        ) : (
          <Button title={review ? 'Проверить' : 'Ответить'} disabled={busy || !text.trim() || text === sent} onPress={submit} />
        )}
        <View style={s.links}>
          <Button
            kind="link"
            title={review ? 'Не помню' : 'Показать ответ'}
            disabled={busy}
            onPress={() => {
              Keyboard.dismiss()
              send(async () => {
                const open = await reveal(course.id, base, item)
                setDue(open.due)
                setShown(open.answer)
              })
            }}
          />
          {tiles && <Button kind="link" title={writing ? 'Собрать из слов' : 'Написать самому'} onPress={switchMode} />}
        </View>
      </View>
    </View>
  )
}

type Look = 'free' | 'used' | 'picked' | 'bad'

function Tile({ word, look, onPress }: { word: string; look: Look; onPress: () => void }) {
  const c = useColors()
  const colors = {
    free: { backgroundColor: c.surface, borderColor: c.line },
    used: { backgroundColor: c.line, borderColor: c.line },
    picked: { backgroundColor: c.accentLight, borderColor: c.accent },
    bad: { backgroundColor: c.badLight, borderColor: c.bad },
  }[look]
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: look === 'used' }} onPress={onPress} style={[s.tile, colors]}>
      {/* Слово ушло в ответ, на его месте остаётся пустая плитка. */}
      <Txt kind="bold" color={look === 'picked' ? 'accent' : look === 'bad' ? 'bad' : 'ink'} style={look === 'used' && s.hidden}>{word}</Txt>
    </Pressable>
  )
}

// Предложение, а не проверка. Микрофона здесь нет: модель голоса в Expo Go не работает.
function SayAloud({ sound }: { sound: Checked['sound'] }) {
  return (
    <View style={s.aloud}>
      <Txt kind="bold">Скажи вслух</Txt>
      <Txt>Один раз с экрана, второй - не глядя.</Txt>
      {sound && <Txt><Txt kind="npc" color="accent">{sound.letter}</Txt>  {sound.hint}</Txt>}
    </View>
  )
}

function Mistake({ checked, home, free }: { checked: Checked; home?: boolean; free?: boolean }) {
  const { verdict, word, hint } = checked
  if (verdict === 'foreign' || verdict === 'trap') {
    return (
      <Card tone="bad">
        <Txt kind="heading" color="bad">{home ? 'Дома так не говорят' : 'Легенда трещит'}</Txt>
        <Txt>{verdict === 'foreign' && !home && `Тебя выдало слово «${word}». `}{hint}</Txt>
      </Card>
    )
  }
  if (free && verdict === 'wrong') {
    return (
      <Card tone="accent">
        <Txt kind="heading">Не узнаю этот ответ</Txt>
        <Txt>Может быть, так тоже можно сказать. Попробуй иначе или посмотри наш вариант.</Txt>
      </Card>
    )
  }
  return (
    <Card tone="accent">
      <Txt kind="heading">{verdict === 'typo' ? 'Почти' : 'Пока не то'}</Txt>
      <Txt>
        {verdict === 'typo' ? `Проверь буквы в слове «${word}».` : 'Сверься с заданием и попробуй сказать иначе или посмотри ответ.'}
      </Txt>
    </Card>
  )
}

const s = StyleSheet.create({
  form: { flexGrow: 1, gap: 12 },
  answer: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, minHeight: 66, paddingVertical: 8, borderBottomWidth: 2 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { minHeight: 48, minWidth: 48, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 12 },
  hidden: { opacity: 0 },
  input: { fontFamily: font.text, fontSize: 17, minHeight: 56, paddingHorizontal: 18, borderWidth: 2, borderRadius: 14 },
  actions: { gap: 4, marginTop: 'auto' },
  links: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 16 },
  aloud: { gap: 4 },
})
