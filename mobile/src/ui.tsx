import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type TextProps } from 'react-native'
import { Icon, type IconName } from './icons'
import { font, useColors, type Colors } from './theme'

// Общие кирпичики экранов. В React Native цвет и шрифт не наследуются от родителя,
// поэтому весь текст идёт через Txt.

type TxtProps = TextProps & { kind?: 'text' | 'bold' | 'npc' | 'small' | 'heading' | 'title' | 'huge'; color?: keyof Colors }

export function Txt({ kind = 'text', color = 'ink', style, ...rest }: TxtProps) {
  const c = useColors()
  return <Text {...rest} style={[s[kind], { color: c[color] }, style]} />
}

type ButtonProps = { title: string; onPress: () => void; disabled?: boolean; kind?: 'main' | 'danger' | 'link' | 'dangerLink' }

export function Button({ title, onPress, disabled, kind = 'main' }: ButtonProps) {
  const c = useColors()
  const link = kind === 'link' || kind === 'dangerLink'
  const color = kind === 'dangerLink' ? 'bad' : link ? 'accent' : 'onAccent'
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        link ? s.link : { backgroundColor: kind === 'danger' ? c.bad : c.accent },
        { opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
      ]}
    >
      <Txt kind="bold" color={color} style={s.center}>{title}</Txt>
    </Pressable>
  )
}

// Круглая кнопка с иконкой. dim - поверх рисунка: фон затемнён, чтобы иконку было видно.
export function Round({ icon, label, onPress, dim }: { icon: IconName; label: string; onPress: () => void; dim?: boolean }) {
  const c = useColors()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [s.round, { backgroundColor: dim ? '#141b40b8' : c.surface, opacity: pressed ? 0.7 : 1 }]}
    >
      <Icon name={icon} tint={dim ? '#eef1f9' : undefined} />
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

// Ход сцены или повторения. Много отрезков на телефоне не разглядеть, тогда полоска сплошная.
export function Steps({ done, total }: { done: number; total: number }) {
  const c = useColors()
  return (
    <View style={s.steps} accessibilityLabel={`Пройдено: ${done} из ${total}`}>
      {total <= 12 ? (
        Array.from({ length: total }, (_, i) => <View key={i} style={[s.step, { backgroundColor: i < done ? c.accent : c.step }]} />)
      ) : (
        <View style={[s.step, { backgroundColor: c.step }]}>
          <View style={[s.solid, { backgroundColor: c.accent, width: `${(done / total) * 100}%` }]} />
        </View>
      )}
    </View>
  )
}

// Выбор одного из нескольких: подписи в ряд, выбранная закрашена.
type SwitchProps = { names: string[]; chosen: number; onChoose: (i: number) => void }

export function Segments({ names, chosen, onChoose }: SwitchProps) {
  const c = useColors()
  return (
    <View style={[s.segments, { backgroundColor: c.surface }]} accessibilityRole="radiogroup">
      {names.map((name, i) => (
        <Pressable
          key={i}
          accessibilityRole="radio"
          accessibilityState={{ checked: i === chosen }}
          onPress={() => onChoose(i)}
          style={[s.segment, i === chosen && { backgroundColor: c.accent }]}
        >
          <Txt kind="small" color={i === chosen ? 'onAccent' : 'ink'}>{name}</Txt>
        </Pressable>
      ))}
    </View>
  )
}

// Выключатель из макета. Системный не берём: на новых iPhone он шире своего места и съезжает.
export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const c = useColors()
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={10}
      onPress={() => onChange(!on)}
      style={[s.toggle, { backgroundColor: on ? c.accent : c.step, alignItems: on ? 'flex-end' : 'flex-start' }]}
    >
      <View style={[s.knob, { backgroundColor: on ? c.onAccent : '#ffffff' }]} />
    </Pressable>
  )
}

// Пустой экран нужного цвета: данные приходят быстро, и заставка бы только мигала.
export function Loading() {
  const c = useColors()
  return <View style={{ flex: 1, backgroundColor: c.bg }} />
}

const s = StyleSheet.create({
  text: { fontFamily: font.text, fontSize: 17, lineHeight: 24 },
  bold: { fontFamily: font.bold, fontSize: 17, lineHeight: 24 },
  small: { fontFamily: font.text, fontSize: 15, lineHeight: 21 },
  npc: { fontFamily: font.bold, fontSize: 23, lineHeight: 30 },
  heading: { fontFamily: font.heading, fontSize: 26, lineHeight: 36 },
  title: { fontFamily: font.title, fontSize: 36, lineHeight: 48 },
  huge: { fontFamily: font.title, fontSize: 50, lineHeight: 66 },
  center: { textAlign: 'center' },
  button: { minHeight: 56, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 16, justifyContent: 'center' },
  link: { minHeight: 48, paddingHorizontal: 8 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  card: { gap: 4, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 16 },
  summary: { alignSelf: 'flex-start', paddingVertical: 4 },
  steps: { flex: 1, flexDirection: 'row', gap: 5 },
  step: { flex: 1, height: 5, borderRadius: 3 },
  solid: { height: 5, borderRadius: 3 },
  toggle: { width: 50, height: 30, padding: 3, justifyContent: 'center', borderRadius: 15 },
  knob: { width: 24, height: 24, borderRadius: 12 },
  segments: { flexDirection: 'row', padding: 4, borderRadius: 14 },
  segment: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 11 },
})
