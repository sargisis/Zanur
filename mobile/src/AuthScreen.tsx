import { useEffect, useRef, useState } from 'react'
import { Keyboard, StyleSheet, View, type TextInputInstance } from 'react-native'
import { getCourses, getHome, login, register, type Course, type HomeScene } from './api'
import Cover from './Cover'
import FormScreen from './FormScreen'
import { installHint } from './install'
import { Ink, Owner, Paper, PaperField, Seal } from './Paper'
import { night, paper, Palette } from './theme'
import { Button, Loading, Txt } from './ui'
import { useKeyboard } from './useKeyboard'

type Step = 'hello' | 'login' | 'register' | 'form' | 'ready'

// Гость: приветствие, вход или новый паспорт. Аккаунт общий с сайтом.
// Марк и Львов вписаны сюда, как примеры на лендинге: курсы сервер отдаёт только после входа.
export default function AuthScreen({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<Step>('hello')
  return (
    <Palette value={night}>
      {step === 'hello' && (
        <Cover image="station" part={0.73}>
          <Txt kind="title">Одно чужое слово, и тебя раскроют</Txt>
          <Txt color="muted">Учи язык внутри истории. Ты едешь под чужим именем, и все вокруг тебя проверяют.</Txt>
          <Button title="Начать историю" onPress={() => setStep('register')} />
          <Button kind="link" title="У меня есть паспорт" onPress={() => setStep('login')} />
          {installHint !== '' && <Txt kind="small" color="muted" style={s.hint}>{installHint}</Txt>}
        </Cover>
      )}
      {(step === 'login' || step === 'register') && (
        // key: при переходе между входом и регистрацией форма создаётся заново, без старых ошибок.
        <Form key={step} isNew={step === 'register'} onStep={setStep} onDone={onDone} />
      )}
      {(step === 'form' || step === 'ready') && <NewPassport step={step} onStep={setStep} onDone={onDone} />}
    </Palette>
  )
}

type Wrong = { email?: string; password?: string }

function Form({ isNew, onStep, onDone }: { isNew: boolean; onStep: (step: Step) => void; onDone: () => void }) {
  const typing = useKeyboard()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState<Wrong>({})
  const second = useRef<TextInputInstance>(null)

  async function submit() {
    if (busy) return
    const now = check(email, password, isNew)
    setWrong(now)
    if (now.email || now.password) return
    Keyboard.dismiss()
    setBusy(true)
    try {
      await (isNew ? register : login)(email.trim(), password)
      if (isNew) onStep('form')
      else onDone()
    } catch (e) {
      // Про занятую почту говорим под почтой, остальное под паролем: он ближе к кнопке.
      const text = (e as Error).message
      setWrong(isNew && text.includes('почта') ? { email: text } : { password: text })
      setBusy(false)
    }
  }

  return (
    <Cover live={isNew} image={isNew ? 'train' : 'station'} part={isNew ? 0.36 : 0.43} onBack={() => onStep('hello')}>
      <View>
        <Txt kind="title">{isNew ? 'Оформи паспорт' : 'С возвращением'}</Txt>
        {!typing && <Txt>{isNew ? 'В нём сохранятся история и слова.' : 'История ждёт там, где ты остановился.'}</Txt>}
      </View>
      <Paper>
        {isNew && !typing && <Owner course="uk-ru" label="Имя в истории" name="Марк" note="Едет во Львов" />}
        <PaperField
          label="Почта"
          placeholder="you@example.com"
          error={wrong.email}
          keyboardType="email-address"
          autoComplete="email"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => second.current?.focus()}
          value={email}
          onChangeText={setEmail}
        />
        <PaperField
          ref={second}
          label="Пароль"
          placeholder={isNew ? 'Придумай пароль' : 'Твой пароль'}
          error={wrong.password}
          note={isNew ? 'Не короче 8 символов' : undefined}
          secureTextEntry
          autoComplete={isNew ? 'new-password' : 'current-password'}
          returnKeyType="go"
          onSubmitEditing={submit}
          value={password}
          onChangeText={setPassword}
        />
      </Paper>
      <View style={s.grow} />
      <Button title={isNew ? 'Создать паспорт' : 'Войти'} disabled={busy} onPress={submit} />
      {!typing && (
        <Button kind="link" title={isNew ? 'Уже есть? Войти' : 'Оформить новый паспорт'} disabled={busy} onPress={() => onStep(isNew ? 'login' : 'register')} />
      )}
    </Cover>
  )
}

// То же проверяет и сервер.
function check(email: string, password: string, isNew: boolean): Wrong {
  return {
    email: email.includes('@') ? undefined : 'Напиши почту, например marko@example.com',
    password: !password ? 'Напиши пароль' : isNew && [...password].length < 8 ? 'Коротко: нужно хотя бы 8 символов' : undefined,
  }
}

type Trip = { course: Course; first: HomeScene }

// Человек уже вошёл, поэтому курс и первая сцена доступны: спрашиваем, как о нём говорить, и выдаём паспорт.
function NewPassport({ step, onStep, onDone }: { step: 'form' | 'ready'; onStep: (step: Step) => void; onDone: () => void }) {
  const [trip, setTrip] = useState<Trip>()
  const goReady = () => onStep('ready')

  useEffect(() => {
    async function load() {
      const [course] = await getCourses()
      setTrip({ course, first: (await getHome(course.id)).scenes[0] })
      if (course.forms.length === 0) goReady() // в этом языке разницы нет
    }
    load().catch(goReady) // не загрузилось - паспорт всё равно готов, выбрать можно в настройках
  }, [])

  if (step === 'ready') return <Ready trip={trip} onDone={onDone} />
  if (!trip) return <Loading />
  return <FormScreen course={trip.course} onDone={goReady} />
}

function Ready({ trip, onDone }: { trip?: Trip; onDone: () => void }) {
  return (
    <Cover live image="train" part={0.51}>
      <View>
        <Txt kind="title">Паспорт готов</Txt>
        <Txt>Запомни: для всех вокруг ты Марк.</Txt>
      </View>
      <Paper>
        <Owner course="uk-ru" label="Имя в истории" name="Марк" note="Едет во Львов">
          <View style={s.accepted}><Seal text="Принят" color={paper.red} size={20} turn={-9} /></View>
        </Owner>
      </Paper>
      {trip && (
        <View style={s.ticket}>
          <Ink kind="name">{trip.first.title}</Ink>
          <Ink>{trip.first.teaser}</Ink>
        </View>
      )}
      <View style={s.grow} />
      <Button title="В путь" onPress={onDone} />
    </Cover>
  )
}

const s = StyleSheet.create({
  grow: { flexGrow: 1, maxHeight: 84 },
  hint: { textAlign: 'center' },
  accepted: { alignSelf: 'flex-end' },
  ticket: { paddingHorizontal: 20, paddingVertical: 14, borderRadius: 16, backgroundColor: night.accent },
})
