import { useRef, useState } from 'react'
import { Keyboard, KeyboardAvoidingView, ScrollView, StyleSheet, TextInput, type TextInputInstance } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { login } from './api'
import Picture from './Picture'
import { font, useColors } from './theme'
import { Button, Txt } from './ui'

// Вход тем же аккаунтом, что и на сайте: прогресс общий.
export default function AuthScreen({ onDone }: { onDone: () => void }) {
  const c = useColors()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const second = useRef<TextInputInstance>(null)

  async function submit() {
    if (busy) return
    if (!email.includes('@')) return setError('Напиши почту, например marko@example.com')
    if (!password) return setError('Напиши пароль')
    Keyboard.dismiss()
    setBusy(true)
    setError('')
    try {
      await login(email.trim(), password)
      onDone()
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }

  const field = [s.field, { color: c.ink, backgroundColor: c.surface, borderColor: c.line }]
  return (
    <SafeAreaView style={[s.screen, { backgroundColor: c.bg }]}>
      <KeyboardAvoidingView behavior="padding" style={s.screen}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
          <Picture course="uk-ru" image="station" style={s.picture} />
          <Txt kind="title">С возвращением</Txt>
          <Txt color="muted">История ждёт там, где ты остановился.</Txt>
          <TextInput
            style={field}
            placeholder="Почта"
            placeholderTextColor={c.muted}
            accessibilityLabel="Почта"
            keyboardType="email-address"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => second.current?.focus()}
            value={email}
            onChangeText={setEmail}
          />
          <TextInput
            ref={second}
            style={field}
            placeholder="Пароль"
            placeholderTextColor={c.muted}
            accessibilityLabel="Пароль"
            secureTextEntry
            autoComplete="current-password"
            returnKeyType="go"
            onSubmitEditing={submit}
            value={password}
            onChangeText={setPassword}
          />
          {error !== '' && <Txt color="bad" accessibilityRole="alert">{error}</Txt>}
          <Button title="Войти" disabled={busy} onPress={submit} />
          <Txt kind="small" color="muted" style={s.note}>Аккаунт создаётся на сайте.</Txt>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 14, paddingHorizontal: 20, paddingBottom: 20 },
  picture: { height: 240, marginHorizontal: -20 },
  field: { fontFamily: font.text, fontSize: 17, minHeight: 56, paddingHorizontal: 18, borderWidth: 2, borderRadius: 14 },
  note: { textAlign: 'center' },
})
