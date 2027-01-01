import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type TextProps } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ApiError } from './api'
import { font, useColors, type Colors } from './theme'

// Общие кирпичики экранов. В React Native цвет и шрифт не наследуются от родителя,
// поэтому весь текст идёт через Txt.

type TxtProps = TextProps & { kind?: 'text' | 'bold' | 'npc' | 'small' | 'title'; color?: keyof Colors }

export function Txt({ kind = 'text', color = 'ink', style, ...rest }: TxtProps) {
  const c = useColors()
  return <Text {...rest} style={[s[kind], { color: c[color] }, style]} />
}

type ButtonProps = { title: string; onPress: () => void; disabled?: boolean; kind?: 'main' | 'danger' | 'link' }

export function Button({ title, onPress, disabled, kind = 'main' }: ButtonProps) {
  const c = useColors()
  const back = kind === 'link' ? 'transparent' : kind === 'danger' ? c.bad : c.accent
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [s.button, kind === 'link' && s.link, { backgroundColor: back, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 }]}
    >
      <Txt kind="bold" color={kind === 'link' ? 'accent' : 'onAccent'} style={s.center}>{title}</Txt>
    </Pressable>
  )
}

// Цветная карточка: верный ответ, разбор ошибки, итог.
export function Card({ tone, children }: { tone: 'good' | 'bad' | 'accent' | 'plain'; children: ReactNode }) {
  const c = useColors()
  const back = { good: c.goodLight, bad: c.badLight, accent: c.accentLight, plain: c.surface }[tone]
  return <View style={[s.card, { backgroundColor: back }]}>{children}</View>
}

// Перевод спрятан, пока его не попросят. Для новой фразы ставь новый key, иначе он останется открытым.
export function Translation({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={8} onPress={() => setOpen(!open)} style={s.summary}>
        <Txt kind="bold" color="accent">{open ? '▾' : '▸'} Перевод</Txt>
      </Pressable>
      {open && <Txt>{text}</Txt>}
    </View>
  )
}

export function Steps({ done, total }: { done: number; total: number }) {
  const c = useColors()
  return (
    <View style={s.steps} accessibilityLabel={`Пройдено реплик: ${done} из ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={[s.step, { backgroundColor: i < done ? c.accent : c.line }]} />
      ))}
    </View>
  )
}

// Шапка сцены и повторения: стрелка назад и полоска прогресса. Без total полоски нет.
export function Bar({ onBack, done = 0, total = 0 }: { onBack: () => void; done?: number; total?: number }) {
  const c = useColors()
  return (
    <View style={s.bar}>
      <Pressable accessibilityRole="button" accessibilityLabel="На главную" hitSlop={10} onPress={onBack} style={s.back}>
        <Txt kind="npc">←</Txt>
      </Pressable>
      {total > 0 && (
        <>
          {/* Много отрезков на телефоне не разглядеть, тогда полоска сплошная. */}
          {total <= 12 ? (
            <Steps done={done} total={total} />
          ) : (
            <View style={[s.step, { backgroundColor: c.line }]}>
              <View style={[s.solid, { backgroundColor: c.accent, width: `${(done / total) * 100}%` }]} />
            </View>
          )}
          <Txt kind="small" color="muted">{Math.min(done + 1, total)} из {total}</Txt>
        </>
      )}
    </View>
  )
}

// Экран не загрузился. Если дело не в связи, показываем, что ответил сервер.
export function Problem({ error, onRetry, onHome }: { error: Error; onRetry: () => void; onHome?: () => void }) {
  const c = useColors()
  const offline = error instanceof ApiError && error.status === 0
  return (
    <SafeAreaView style={[s.problem, { backgroundColor: c.bg }]}>
      <Txt kind="title">{offline ? 'Связь пропала' : 'Не получилось'}</Txt>
      <Txt color="muted">
        {offline
          ? 'То, что ты уже прошёл, сохранено. Проверь, что телефон в той же сети Wi-Fi, что и компьютер, а сервер запущен.'
          : error.message}
      </Txt>
      <Button title="Попробовать ещё раз" onPress={onRetry} />
      {onHome && <Button kind="link" title="На главную" onPress={onHome} />}
    </SafeAreaView>
  )
}

export function Loading() {
  const c = useColors()
  return (
    <View style={[s.loading, { backgroundColor: c.bg }]}>
      <Txt kind="title" color="accent">Zanur</Txt>
    </View>
  )
}

const s = StyleSheet.create({
  text: { fontFamily: font.text, fontSize: 17, lineHeight: 24 },
  bold: { fontFamily: font.bold, fontSize: 17, lineHeight: 24 },
  small: { fontFamily: font.text, fontSize: 15, lineHeight: 21 },
  npc: { fontFamily: font.bold, fontSize: 22, lineHeight: 30 },
  title: { fontFamily: font.title, fontSize: 30, lineHeight: 42 },
  center: { textAlign: 'center' },
  button: { minHeight: 52, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 14, justifyContent: 'center' },
  link: { minHeight: 44, paddingHorizontal: 8 },
  card: { gap: 6, paddingVertical: 16, paddingHorizontal: 18, borderRadius: 20 },
  summary: { alignSelf: 'flex-start', paddingVertical: 4 },
  steps: { flex: 1, flexDirection: 'row', gap: 5 },
  step: { flex: 1, height: 6, borderRadius: 3 },
  solid: { height: 6, borderRadius: 3 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 52, paddingHorizontal: 20 },
  back: { width: 30 },
  problem: { flex: 1, justifyContent: 'center', gap: 16, padding: 20 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
})
